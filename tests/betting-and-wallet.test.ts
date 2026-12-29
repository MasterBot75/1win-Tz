import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { ensureDatabaseReady, resetTestDbState } from "@/db";
import { bets, markets, matches, selections, settlements, userProfiles, users, wallets, walletTransactions } from "@/db/schema";
import {
  BetValidationError,
  calculateAccumulatorReturn,
  evaluateSelectionOutcome,
  executeBetCashOut,
  getUserBetsHistory,
  placeDemoBets,
  settleMatchAndBets,
} from "@/lib/betting/engine";
import { demoDepositCredits, mutateDemoWalletTx, WalletError } from "@/lib/wallet/service";
import { hashPassword, verifyPassword } from "@/lib/auth/crypto";
import { authorizeCasinoGameLaunch } from "@/lib/providers/casino";
import { assertRealMoneyAllowed, RegulatoryPaymentLockError } from "@/lib/payments/tanzania-stub";

describe("1WIN TZ Core Betting, Wallet, Settlement & Security Engine (PostgreSQL)", () => {
  let playerUserId: number;
  let match1Id: number;
  let match2Id: number;
  let match1HomeSelId: number;
  let match1HomeOdds: number;
  let match2HomeSelId: number;
  let match2HomeOdds: number;

  beforeAll(async () => {
    process.env.DATABASE_URL = "memory://";
    resetTestDbState();
    const db = await ensureDatabaseReady();

    const [player] = await db
      .select()
      .from(users)
      .where(eq(users.email, "player@1wintz.demo"))
      .limit(1);
    playerUserId = player.id;

    const allMatches = await db.select().from(matches);
    match1Id = allMatches[0].id;
    match2Id = allMatches[1].id;

    const [mk1] = await db
      .select()
      .from(markets)
      .where(eq(markets.matchId, match1Id))
      .limit(1);
    const sels1 = await db.select().from(selections).where(eq(selections.marketId, mk1.id));
    const home1 = sels1.find((s) => s.outcomeKey === "home")!;
    match1HomeSelId = home1.id;
    match1HomeOdds = parseFloat(home1.odds);

    const [mk2] = await db
      .select()
      .from(markets)
      .where(eq(markets.matchId, match2Id))
      .limit(1);
    const sels2 = await db.select().from(selections).where(eq(selections.marketId, mk2.id));
    const home2 = sels2.find((s) => s.outcomeKey === "home")!;
    match2HomeSelId = home2.id;
    match2HomeOdds = parseFloat(home2.odds);
  });

  it("hashes and verifies passwords securely with scrypt", () => {
    const hash = hashPassword("StrongPass!2026");
    expect(hash.startsWith("scrypt:")).toBe(true);
    expect(verifyPassword("StrongPass!2026", hash)).toBe(true);
    expect(verifyPassword("WrongPass", hash)).toBe(false);
  });

  it("calculates accumulator combined odds and potential return accurately", () => {
    const res = calculateAccumulatorReturn(10000, [1.85, 2.2, 1.5]);
    expect(res.totalOdds).toBe(6.105);
    expect(res.potentialReturn).toBe(61050);
  });

  it("evaluates all football market settlement outcomes accurately", () => {
    const result = {
      matchId: 1,
      finalStatus: "finished" as const,
      homeScore: 2,
      awayScore: 1,
      htHomeScore: 1,
      htAwayScore: 0,
      resultSource: "test",
    };

    expect(evaluateSelectionOutcome("1x2", "home", result)).toBe("won");
    expect(evaluateSelectionOutcome("1x2", "draw", result)).toBe("lost");
    expect(evaluateSelectionOutcome("btts", "yes", result)).toBe("won");
    expect(evaluateSelectionOutcome("over_under_goals", "over_2.5", result)).toBe("won");
    expect(evaluateSelectionOutcome("over_under_goals", "under_2.5", result)).toBe("lost");
    expect(evaluateSelectionOutcome("correct_score", "2-1", result)).toBe("won");
    expect(evaluateSelectionOutcome("ht_ft", "1/1", result)).toBe("won");
    expect(evaluateSelectionOutcome("dnb", "home", { ...result, homeScore: 1, awayScore: 1 })).toBe("void");
    expect(
      evaluateSelectionOutcome("1x2", "home", { ...result, finalStatus: "postponed" })
    ).toBe("void");
  });

  it("enforces idempotent demo wallet deposits and prevents negative balances", async () => {
    const dep1 = await demoDepositCredits(playerUserId, 50000, "test_dep_idemp_1");
    expect(dep1.duplicate).toBe(false);
    expect(dep1.balanceAfter).toBe(550000);

    // Repeating same idempotency key does NOT credit twice
    const depDup = await demoDepositCredits(playerUserId, 50000, "test_dep_idemp_1");
    expect(depDup.duplicate).toBe(true);
    expect(depDup.balanceAfter).toBe(550000);

    // Responsible gambling daily stake limit (TZS 250,000 on demo player) blocks oversized bet
    await expect(
      placeDemoBets({
        userId: playerUserId,
        betType: "single",
        stake: 300_000,
        acceptOddsChanges: true,
        selections: [{ selectionId: match1HomeSelId, expectedOdds: match1HomeOdds }],
      })
    ).rejects.toThrow(BetValidationError);

    // Direct wallet debit exceeding balance fails cleanly with WalletError (no negative balance)
    const db = await ensureDatabaseReady();
    await expect(
      db.transaction(async (tx) => {
        await mutateDemoWalletTx(tx as unknown as typeof db, {
          userId: playerUserId,
          amount: 4_000_000,
          direction: "debit",
          txType: "bet_stake",
          idempotencyKey: "test_overdraft_attempt",
          description: "Overdraft protection test",
        });
      })
    ).rejects.toThrow(WalletError);
  });

  it("rejects odds mismatch when acceptOddsChanges is false", async () => {
    await expect(
      placeDemoBets({
        userId: playerUserId,
        betType: "single",
        stake: 5000,
        acceptOddsChanges: false,
        selections: [{ selectionId: match1HomeSelId, expectedOdds: 9.99 }],
      })
    ).rejects.toThrow(BetValidationError);
  });

  it("places single & accumulator demo bets, settles idempotently, and prevents double payout", async () => {
    const db = await ensureDatabaseReady();

    // Place a Single bet on Match 1 Home Win (TZS 10,000)
    const singleRes = await placeDemoBets({
      userId: playerUserId,
      betType: "single",
      stake: 10000,
      acceptOddsChanges: false,
      selections: [{ selectionId: match1HomeSelId, expectedOdds: match1HomeOdds }],
    });
    expect(singleRes.betIds.length).toBe(1);

    // Place a 2-leg Accumulator on Match 1 Home + Match 2 Home (TZS 10,000)
    const accaRes = await placeDemoBets({
      userId: playerUserId,
      betType: "accumulator",
      stake: 10000,
      acceptOddsChanges: false,
      selections: [
        { selectionId: match1HomeSelId, expectedOdds: match1HomeOdds },
        { selectionId: match2HomeSelId, expectedOdds: match2HomeOdds },
      ],
    });
    expect(accaRes.betIds.length).toBe(1);

    const [walletBeforeSettle] = await db
      .select()
      .from(wallets)
      .where(eq(wallets.userId, playerUserId));
    const balBefore = parseFloat(walletBeforeSettle.balance);

    // Settle Match 1 as Home Win (2-1) -> Single bet wins; Accumulator stays open awaiting Match 2
    const settle1 = await settleMatchAndBets({
      matchId: match1Id,
      finalStatus: "finished",
      homeScore: 2,
      awayScore: 1,
      resultSource: "vitest-verified",
    });
    expect(settle1.settledBetsCount).toBe(1);
    expect(settle1.totalPayoutCredited).toBeCloseTo(10000 * match1HomeOdds, 2);

    // Re-running settlement on Match 1 MUST be idempotent (0 additional bets settled / 0 double payout!)
    const settle1Again = await settleMatchAndBets({
      matchId: match1Id,
      finalStatus: "finished",
      homeScore: 2,
      awayScore: 1,
      resultSource: "vitest-verified",
    });
    expect(settle1Again.settledBetsCount).toBe(0);
    expect(settle1Again.totalPayoutCredited).toBe(0);

    // Settle Match 2 as Postponed (Void) -> Accumulator leg 2 is void (1.00), so Accumulator pays out Leg 1 odds only!
    const settle2 = await settleMatchAndBets({
      matchId: match2Id,
      finalStatus: "postponed",
      homeScore: 0,
      awayScore: 0,
      resultSource: "vitest-verified",
    });
    expect(settle2.settledBetsCount).toBe(1);
    expect(settle2.totalPayoutCredited).toBeCloseTo(10000 * match1HomeOdds, 2);

    const [walletAfterSettle] = await db
      .select()
      .from(wallets)
      .where(eq(wallets.userId, playerUserId));
    expect(parseFloat(walletAfterSettle.balance)).toBeCloseTo(
      balBefore + 2 * (10000 * match1HomeOdds),
      2
    );

    const settledRows = await db.select().from(settlements);
    expect(settledRows.length).toBe(2);

    const ledger = await db
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.userId, playerUserId));
    expect(ledger.length).toBeGreaterThanOrEqual(5);

    const [accaBet] = await db.select().from(bets).where(eq(bets.id, accaRes.betIds[0]));
    expect(accaBet.status).toBe("won");
  });

  it("blocks unauthorized casino providers and locks real-money Tanzanian payments in demo mode", async () => {
    const blockedPartner = await authorizeCasinoGameLaunch({
      gameSlug: "spribe-aviator",
      mode: "demo",
      currency: "TZS",
      locale: "en",
    });
    expect(blockedPartner.authorized).toBe(false);
    expect(blockedPartner.launchType).toBe("unavailable_pending_agreement");

    const allowedDemo = await authorizeCasinoGameLaunch({
      gameSlug: "1wintz-crash",
      mode: "demo",
      currency: "TZS",
      locale: "en",
    });
    expect(allowedDemo.authorized).toBe(true);
    expect(allowedDemo.launchType).toBe("internal_demo_sandbox");

    // Verify additional 1WIN TZ Originals Demo titles are playable
    for (const slug of [
      "1wintz-mines",
      "1wintz-mines-classic",
      "1wintz-jet-xpress",
      "1wintz-rocket-boost",
      "1wintz-plinko",
    ]) {
      const res = await authorizeCasinoGameLaunch({
        gameSlug: slug,
        mode: "demo",
        currency: "TZS",
        locale: "en",
      });
      expect(res.authorized).toBe(true);
    }

    expect(() => assertRealMoneyAllowed()).toThrow(RegulatoryPaymentLockError);
  });

  it("prevents duplicate bets via idempotency key, blocks suspended markets & reconciles wallet ledger", async () => {
    const db = await ensureDatabaseReady();
    const allMatches = await db.select().from(matches);
    const openMatch = allMatches.find((m) => m.status === "scheduled")!;
    const matchMarkets = await db
      .select()
      .from(markets)
      .where(eq(markets.matchId, openMatch.id));
    const mk1x2 = matchMarkets.find((m) => m.marketKey === "1x2")!;
    const mkBtts = matchMarkets.find((m) => m.marketKey === "btts")!;
    const sels1x2 = await db.select().from(selections).where(eq(selections.marketId, mk1x2.id));
    const selsBtts = await db.select().from(selections).where(eq(selections.marketId, mkBtts.id));
    const s1 = sels1x2[0];
    const s2 = selsBtts[0];

    // 1. Rejects same-match accumulator
    await expect(
      placeDemoBets({
        userId: playerUserId,
        betType: "accumulator",
        stake: 5000,
        acceptOddsChanges: true,
        selections: [
          { selectionId: s1.id, expectedOdds: parseFloat(s1.odds) },
          { selectionId: s2.id, expectedOdds: parseFloat(s2.odds) },
        ],
      })
    ).rejects.toThrow(BetValidationError);

    // 2. Duplicate bet prevention via idempotencyKey
    const first = await placeDemoBets({
      userId: playerUserId,
      betType: "single",
      stake: 5000,
      acceptOddsChanges: true,
      idempotencyKey: "dup_guard_test_key_01",
      selections: [{ selectionId: s1.id, expectedOdds: parseFloat(s1.odds) }],
    });
    const balAfterFirst = first.balanceAfter;

    const retry = await placeDemoBets({
      userId: playerUserId,
      betType: "single",
      stake: 5000,
      acceptOddsChanges: true,
      idempotencyKey: "dup_guard_test_key_01",
      selections: [{ selectionId: s1.id, expectedOdds: parseFloat(s1.odds) }],
    });
    expect(retry.betIds).toEqual(first.betIds);

    // Confirm balance did NOT deduct twice
    const [wRow] = await db.select().from(wallets).where(eq(wallets.userId, playerUserId));
    expect(parseFloat(wRow.balance)).toBeCloseTo(balAfterFirst, 2);

    // 3. Rejects bet on suspended market
    await db.update(markets).set({ status: "suspended" }).where(eq(markets.id, mk1x2.id));
    await expect(
      placeDemoBets({
        userId: playerUserId,
        betType: "single",
        stake: 5000,
        acceptOddsChanges: true,
        selections: [{ selectionId: s1.id, expectedOdds: parseFloat(s1.odds) }],
      })
    ).rejects.toThrow(BetValidationError);
    await db.update(markets).set({ status: "open" }).where(eq(markets.id, mk1x2.id));

    // 4. Ledger mathematical integrity: SUM(wallet_transactions.amount) === wallets.balance
    const allTxs = await db
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.userId, playerUserId));
    const ledgerSum = allTxs.reduce((acc, t) => acc + parseFloat(t.amount), 0);
    expect(ledgerSum).toBeCloseTo(parseFloat(wRow.balance), 2);
  });

  it("calculates live Cash Out offers, executes atomic Cash Out, and prevents double payout on match settlement", async () => {
    const db = await ensureDatabaseReady();
    const openMatch = (await db.select().from(matches)).find((m) => m.status === "scheduled")!;
    const mk1x2 = (await db.select().from(markets).where(eq(markets.matchId, openMatch.id))).find(
      (m) => m.marketKey === "1x2"
    )!;
    const sels = await db.select().from(selections).where(eq(selections.marketId, mk1x2.id));
    const homeSel = sels.find((s) => s.outcomeKey === "home") || sels[0];
    const origOdds = parseFloat(homeSel.odds);

    // Place a 10,000 stake bet
    const placed = await placeDemoBets({
      userId: playerUserId,
      betType: "single",
      stake: 10000,
      acceptOddsChanges: true,
      idempotencyKey: "cashout_test_bet_01",
      selections: [{ selectionId: homeSel.id, expectedOdds: origOdds }],
    });
    const betId = placed.betIds[0];
    const balAfterBet = placed.balanceAfter;

    // 1. Pre-match quote (odds unchanged -> 95% of stake = 9,500)
    const openList1 = await getUserBetsHistory(playerUserId, "open");
    const betRec1 = openList1.find((b) => b.id === betId)!;
    expect(betRec1.cashOut?.available).toBe(true);
    expect(betRec1.cashOut?.amount).toBeCloseTo(9500, 1);

    // 2. Live odds shorten significantly (team leading -> profitable cash out!)
    const shorterOdds = Math.max(1.1, +(origOdds * 0.6).toFixed(2));
    await db
      .update(selections)
      .set({ odds: shorterOdds.toFixed(4) })
      .where(eq(selections.id, homeSel.id));

    const openList2 = await getUserBetsHistory(playerUserId, "open");
    const betRec2 = openList2.find((b) => b.id === betId)!;
    expect(betRec2.cashOut?.available).toBe(true);
    expect(betRec2.cashOut!.amount).toBeGreaterThan(10000);

    // 3. Suspended market blocks Cash Out
    await db.update(markets).set({ status: "suspended" }).where(eq(markets.id, mk1x2.id));
    await expect(executeBetCashOut({ userId: playerUserId, betId })).rejects.toThrow(
      BetValidationError
    );
    await db.update(markets).set({ status: "open" }).where(eq(markets.id, mk1x2.id));

    // 4. Execute atomic Cash Out -> credits wallet & marks bet cashed_out
    const co = await executeBetCashOut({
      userId: playerUserId,
      betId,
      expectedAmount: betRec2.cashOut!.amount,
    });
    expect(co.cashOutAmount).toBeCloseTo(betRec2.cashOut!.amount, 2);
    expect(co.newBalance).toBeCloseTo(balAfterBet + co.cashOutAmount, 2);

    // 5. Re-executing Cash Out MUST be rejected (idempotent)
    await expect(executeBetCashOut({ userId: playerUserId, betId })).rejects.toThrow(
      BetValidationError
    );

    // 6. Settling the match later MUST NOT double-pay the cashed-out bet
    const settleAfter = await settleMatchAndBets({
      matchId: openMatch.id,
      finalStatus: "finished",
      homeScore: 3,
      awayScore: 0,
      resultSource: "vitest-cashout-check",
    });
    expect(settleAfter.details.some((d) => d.betId === betId)).toBe(false);

    const [betAfter] = await db.select().from(bets).where(eq(bets.id, betId));
    expect(betAfter.status).toBe("cashed_out");
    expect(parseFloat(betAfter.payout)).toBeCloseTo(co.cashOutAmount, 2);
  });

  it("debits the user's selected currency wallet when multiple currency wallets exist (e.g., KES 0 + TZS 1,055)", async () => {
    const db = await ensureDatabaseReady();

    // Create a real-account user whose first wallet row is KES 0.00, and second wallet row is TZS 1,055.00
    const [realUser] = await db
      .insert(users)
      .values({
        publicId: "test-multicurrency-001",
        username: "multicurrency_bettor",
        email: "multicurrency@example.com",
        passwordHash: hashPassword("TestPass123!"),
        status: "active",
      })
      .returning();

    await db.insert(userProfiles).values({
      userId: realUser.id,
      countryCode: "KE",
      currency: "TZS",
      locale: "en",
      timezone: "Africa/Dar_es_Salaam",
    });

    // Insert empty KES wallet FIRST (so naive LIMIT 1 without currency/walletId would pick KES 0!)
    const [kesWallet] = await db
      .insert(wallets)
      .values({
        userId: realUser.id,
        walletType: "real",
        currency: "KES",
        balance: "0.00",
      })
      .returning();

    // Insert funded TZS wallet SECOND
    const [tzsWallet] = await db
      .insert(wallets)
      .values({
        userId: realUser.id,
        walletType: "real",
        currency: "TZS",
        balance: "1055.00",
      })
      .returning();

    const openMatch = (await db.select().from(matches)).find((m) => m.status === "scheduled")!;
    const mk1x2 = (await db.select().from(markets).where(eq(markets.matchId, openMatch.id))).find(
      (m) => m.marketKey === "1x2"
    )!;
    const [sel] = await db.select().from(selections).where(eq(selections.marketId, mk1x2.id));

    // Place a 500 TZS bet using the selected TZS wallet
    const placed = await placeDemoBets({
      userId: realUser.id,
      walletId: tzsWallet.id,
      currency: "TZS",
      betType: "single",
      stake: 500,
      acceptOddsChanges: true,
      idempotencyKey: "multi_wallet_tzs_bet_01",
      selections: [{ selectionId: sel.id, expectedOdds: parseFloat(sel.odds) }],
    });

    expect(placed.balanceAfter).toBeCloseTo(555, 2);

    const [tzsAfter] = await db.select().from(wallets).where(eq(wallets.id, tzsWallet.id));
    const [kesAfter] = await db.select().from(wallets).where(eq(wallets.id, kesWallet.id));
    expect(parseFloat(tzsAfter.balance)).toBeCloseTo(555, 2);
    expect(parseFloat(kesAfter.balance)).toBeCloseTo(0, 2);

    const [betRow] = await db.select().from(bets).where(eq(bets.id, placed.betIds[0]));
    expect(betRow.walletId).toBe(tzsWallet.id);
    expect(betRow.currency).toBe("TZS");

    // Even if user switches active profile currency to KES before match settles, winnings must credit the original TZS wallet!
    await db
      .update(userProfiles)
      .set({ currency: "KES" })
      .where(eq(userProfiles.userId, realUser.id));

    const homeWon = sel.outcomeKey === "home";
    await settleMatchAndBets({
      matchId: openMatch.id,
      finalStatus: "finished",
      homeScore: homeWon ? 2 : 0,
      awayScore: homeWon ? 0 : 2,
      resultSource: "vitest-multiwallet-check",
    });

    const [tzsFinal] = await db.select().from(wallets).where(eq(wallets.id, tzsWallet.id));
    const [kesFinal] = await db.select().from(wallets).where(eq(wallets.id, kesWallet.id));
    if (sel.outcomeKey === "home" || sel.outcomeKey === "away") {
      expect(parseFloat(tzsFinal.balance)).toBeGreaterThan(555);
    }
    expect(parseFloat(kesFinal.balance)).toBeCloseTo(0, 2);
  });
});
