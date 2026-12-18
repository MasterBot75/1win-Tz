import crypto from "node:crypto";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import {
  auditLogs,
  bets,
  betSelections,
  markets,
  matches,
  responsibleGamblingLimits,
  selections,
  settlements,
  teams,
  users,
} from "@/db/schema";
import { mutateDemoWalletTx, WalletError } from "@/lib/wallet/service";
import { recordAffiliateRevShareForBet } from "@/lib/affiliates/service";
import { roundMoney, roundOdds } from "@/lib/utils";

export const MIN_DEMO_STAKE_TZS = 25;
export const MAX_DEMO_STAKE_TZS = 7_000_000;
export const MAX_ACCUMULATOR_LEGS = 20;

export interface PlaceBetRequest {
  userId: number;
  betType: "single" | "accumulator";
  stake: number;
  acceptOddsChanges: boolean;
  idempotencyKey?: string;
  selections: Array<{
    selectionId: number;
    expectedOdds: number;
  }>;
  ipAddress?: string;
}

export class BetValidationError extends Error {
  constructor(
    message: string,
    public readonly statusCode = 400,
    public readonly extra?: Record<string, unknown>
  ) {
    super(message);
    this.name = "BetValidationError";
  }
}

function generateBetCode(): string {
  return `1WTZ-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

export function calculateAccumulatorReturn(
  stake: number,
  legOdds: number[]
): { totalOdds: number; potentialReturn: number } {
  const totalOdds = roundOdds(legOdds.reduce((acc, o) => acc * o, 1));
  const potentialReturn = roundMoney(stake * totalOdds);
  return { totalOdds, potentialReturn };
}

export async function placeDemoBets(req: PlaceBetRequest): Promise<{
  betIds: number[];
  betCodes: string[];
  totalDebited: number;
  balanceAfter: number;
}> {
  const db = await ensureDatabaseReady();
  const safeStake = roundMoney(req.stake);

  if (!Number.isFinite(safeStake) || safeStake < MIN_DEMO_STAKE_TZS || safeStake > MAX_DEMO_STAKE_TZS) {
    throw new BetValidationError(
      `Stake must be between TZS ${MIN_DEMO_STAKE_TZS.toLocaleString()} and TZS ${MAX_DEMO_STAKE_TZS.toLocaleString()}.`
    );
  }

  if (!req.selections || req.selections.length === 0) {
    throw new BetValidationError("At least one selection is required.");
  }

  if (req.selections.length > MAX_ACCUMULATOR_LEGS) {
    throw new BetValidationError(`Maximum ${MAX_ACCUMULATOR_LEGS} selections allowed per slip.`);
  }

  // Duplicate selection check
  const selIds = req.selections.map((s) => s.selectionId);
  if (new Set(selIds).size !== selIds.length) {
    throw new BetValidationError("Duplicate selections are not allowed.");
  }

  const effectiveBetType = req.selections.length === 1 ? "single" : req.betType;
  const totalRequiredStake =
    effectiveBetType === "single" ? roundMoney(safeStake * req.selections.length) : safeStake;

  return await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;

    // 0. Idempotency check: prevent duplicate bet submission on retry / double-click
    if (req.idempotencyKey) {
      const existingBets = await dbTx
        .select()
        .from(bets)
        .where(eq(bets.idempotencyKey, req.idempotencyKey));
      if (existingBets.length > 0) {
        const existingFirst = existingBets[0];
        if (existingFirst.userId !== req.userId) {
          throw new BetValidationError("Invalid idempotency key.", 403);
        }
        return {
          betIds: existingBets.map((b) => b.id),
          betCodes: existingBets.map((b) => b.betCode),
          totalDebited: existingBets.reduce((sum, b) => sum + parseFloat(b.stake), 0),
          balanceAfter: 0,
        };
      }
    }

    // 1. Validate User Status & Responsible Gambling Self-Exclusion / Limits
    const [userRow] = await dbTx.select().from(users).where(eq(users.id, req.userId)).limit(1);
    if (!userRow) throw new BetValidationError("User account not found.", 404);
    if (userRow.status !== "active") {
      throw new BetValidationError(`Account is ${userRow.status}. Demo betting is disabled.`, 403);
    }

    const [rgLimits] = await dbTx
      .select()
      .from(responsibleGamblingLimits)
      .where(eq(responsibleGamblingLimits.userId, req.userId))
      .limit(1);

    if (rgLimits?.selfExcludedUntil && rgLimits.selfExcludedUntil > new Date()) {
      throw new BetValidationError(
        "Your account is currently in a self-exclusion period. Betting is disabled.",
        403
      );
    }

    if (rgLimits?.dailyStakeLimit) {
      const limitVal = parseFloat(rgLimits.dailyStakeLimit);
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);
      const todaysBets = await dbTx
        .select({ stake: bets.stake })
        .from(bets)
        .where(and(eq(bets.userId, req.userId), gte(bets.placedAt, startOfDay)));
      const stakedToday = todaysBets.reduce((acc, b) => acc + parseFloat(b.stake), 0);
      if (stakedToday + totalRequiredStake > limitVal) {
        throw new BetValidationError(
          `Daily responsible gambling demo stake limit (TZS ${limitVal.toLocaleString()}) exceeded.`,
          400
        );
      }
    }

    // 2. Fetch authoritative selections, markets, and matches from PostgreSQL
    const dbSelections = await dbTx
      .select({
        selectionId: selections.id,
        selectionLabel: selections.label,
        selectionOdds: selections.odds,
        selectionStatus: selections.status,
        marketId: markets.id,
        marketName: markets.name,
        marketStatus: markets.status,
        matchId: matches.id,
        matchStatus: matches.status,
        homeTeamId: matches.homeTeamId,
        awayTeamId: matches.awayTeamId,
      })
      .from(selections)
      .innerJoin(markets, eq(selections.marketId, markets.id))
      .innerJoin(matches, eq(markets.matchId, matches.id))
      .where(inArray(selections.id, selIds));

    if (dbSelections.length !== selIds.length) {
      throw new BetValidationError("One or more selected outcomes do not exist.");
    }

    const teamIds = Array.from(
      new Set(dbSelections.flatMap((s) => [s.homeTeamId, s.awayTeamId]))
    );
    const teamRows = await dbTx.select().from(teams).where(inArray(teams.id, teamIds));
    const teamMap = new Map(teamRows.map((t) => [t.id, t.shortName]));

    const expectedById = new Map(req.selections.map((s) => [s.selectionId, s.expectedOdds]));
    const updatedSelections: Array<{ selectionId: number; currentOdds: number; status: string }> = [];
    let oddsChangedDetected = false;

    const matchIdSet = new Set<number>();
    const validLegs = [];

    for (const s of dbSelections) {
      const currentOdds = parseFloat(s.selectionOdds);
      updatedSelections.push({
        selectionId: s.selectionId,
        currentOdds,
        status: s.selectionStatus,
      });

      if (!["scheduled", "live", "halftime"].includes(s.matchStatus)) {
        throw new BetValidationError("Cannot place bets on finished, postponed, or cancelled matches.", 400, {
          updatedSelections,
        });
      }
      if (s.marketStatus !== "open" || s.selectionStatus !== "open") {
        throw new BetValidationError(
          `Market "${s.marketName}" is currently suspended or closed.`,
          400,
          { updatedSelections }
        );
      }

      const expectedOdds = expectedById.get(s.selectionId) ?? currentOdds;
      if (Math.abs(currentOdds - expectedOdds) > 0.0001) {
        oddsChangedDetected = true;
      }

      matchIdSet.add(s.matchId);
      validLegs.push({
        ...s,
        currentOdds,
        matchTitle: `${teamMap.get(s.homeTeamId) ?? "Home"} vs ${teamMap.get(s.awayTeamId) ?? "Away"}`,
      });
    }

    if (effectiveBetType === "accumulator" && matchIdSet.size < validLegs.length) {
      throw new BetValidationError(
        "Accumulators cannot combine multiple selections from the same match."
      );
    }

    if (oddsChangedDetected && !req.acceptOddsChanges) {
      throw new BetValidationError(
        "Odds have changed since you added selections. Please review and confirm.",
        409,
        { oddsChanged: true, updatedSelections }
      );
    }

    // 3. Create Bet Records & Debit Demo Wallet Atomically
    const createdBetIds: number[] = [];
    const createdBetCodes: string[] = [];
    let finalBalanceAfter = 0;

    if (effectiveBetType === "accumulator") {
      const { totalOdds, potentialReturn } = calculateAccumulatorReturn(
        safeStake,
        validLegs.map((l) => l.currentOdds)
      );
      const betCode = generateBetCode();

      const walletMutation = await mutateDemoWalletTx(dbTx, {
        userId: req.userId,
        amount: safeStake,
        direction: "debit",
        txType: "bet_stake",
        idempotencyKey: `bet_stake_${betCode}`,
        description: `Demo Accumulator Bet (${validLegs.length} legs) · ${betCode}`,
        referenceType: "bet",
        referenceId: betCode,
      });
      finalBalanceAfter = walletMutation.balanceAfter;

      const [betRow] = await dbTx
        .insert(bets)
        .values({
          betCode,
          idempotencyKey: req.idempotencyKey ?? null,
          userId: req.userId,
          walletId: walletMutation.walletId,
          betType: "accumulator",
          stake: safeStake.toFixed(2),
          totalOdds: totalOdds.toFixed(4),
          potentialReturn: potentialReturn.toFixed(2),
          currency: "TZS",
          status: "open",
        })
        .returning();

      await dbTx.insert(betSelections).values(
        validLegs.map((leg) => ({
          betId: betRow.id,
          matchId: leg.matchId,
          marketId: leg.marketId,
          selectionId: leg.selectionId,
          matchTitle: leg.matchTitle,
          marketName: leg.marketName,
          selectionLabel: leg.selectionLabel,
          oddsAtPlacement: leg.currentOdds.toFixed(4),
          status: "open",
        }))
      );

      createdBetIds.push(betRow.id);
      createdBetCodes.push(betCode);
    } else {
      // Single bet per selection
      let singleIdx = 0;
      for (const leg of validLegs) {
        const betCode = generateBetCode();
        const singleIdempKey = req.idempotencyKey
          ? singleIdx === 0
            ? req.idempotencyKey
            : `${req.idempotencyKey}_${singleIdx}`
          : null;
        singleIdx += 1;
        const potentialReturn = roundMoney(safeStake * leg.currentOdds);

        const walletMutation = await mutateDemoWalletTx(dbTx, {
          userId: req.userId,
          amount: safeStake,
          direction: "debit",
          txType: "bet_stake",
          idempotencyKey: `bet_stake_${betCode}`,
          description: `Demo Single Bet (${leg.matchTitle}) · ${betCode}`,
          referenceType: "bet",
          referenceId: betCode,
        });
        finalBalanceAfter = walletMutation.balanceAfter;

        const [betRow] = await dbTx
          .insert(bets)
          .values({
            betCode,
            idempotencyKey: singleIdempKey,
            userId: req.userId,
            walletId: walletMutation.walletId,
            betType: "single",
            stake: safeStake.toFixed(2),
            totalOdds: leg.currentOdds.toFixed(4),
            potentialReturn: potentialReturn.toFixed(2),
            currency: "TZS",
            status: "open",
          })
          .returning();

        await dbTx.insert(betSelections).values({
          betId: betRow.id,
          matchId: leg.matchId,
          marketId: leg.marketId,
          selectionId: leg.selectionId,
          matchTitle: leg.matchTitle,
          marketName: leg.marketName,
          selectionLabel: leg.selectionLabel,
          oddsAtPlacement: leg.currentOdds.toFixed(4),
          status: "open",
        });

        createdBetIds.push(betRow.id);
        createdBetCodes.push(betCode);
      }
    }

    await dbTx.insert(auditLogs).values({
      userId: req.userId,
      action: "bet.placed",
      entityType: "bet",
      entityId: createdBetIds.join(","),
      ipAddress: req.ipAddress ?? null,
      details: {
        betType: effectiveBetType,
        betCodes: createdBetCodes,
        totalDebited: totalRequiredStake,
        demoMode: true,
      },
    });

    return {
      betIds: createdBetIds,
      betCodes: createdBetCodes,
      totalDebited: totalRequiredStake,
      balanceAfter: finalBalanceAfter,
    };
  });
}

export interface VerifiedMatchResultInput {
  matchId: number;
  finalStatus: "finished" | "postponed" | "cancelled" | "abandoned";
  homeScore: number;
  awayScore: number;
  htHomeScore?: number;
  htAwayScore?: number;
  totalCorners?: number;
  totalCards?: number;
  firstTeamToScore?: "home" | "away" | "none";
  lastTeamToScore?: "home" | "away" | "none";
  resultSource: string; // e.g. "api-football-verified" | "admin-demo-verification"
  settledByUserId?: number;
}

export function evaluateSelectionOutcome(
  marketKey: string,
  outcomeKey: string,
  result: VerifiedMatchResultInput
): "won" | "lost" | "void" {
  // Postponed / Cancelled / Abandoned matches void all unsettled markets
  if (result.finalStatus !== "finished") {
    return "void";
  }

  const h = result.homeScore;
  const a = result.awayScore;
  const total = h + a;
  const htH = result.htHomeScore ?? Math.floor(h / 2);
  const htA = result.htAwayScore ?? Math.floor(a / 2);

  switch (marketKey) {
    case "1x2":
      if (outcomeKey === "home") return h > a ? "won" : "lost";
      if (outcomeKey === "draw") return h === a ? "won" : "lost";
      if (outcomeKey === "away") return a > h ? "won" : "lost";
      return "void";

    case "double_chance":
      if (outcomeKey === "1x") return h >= a ? "won" : "lost";
      if (outcomeKey === "12") return h !== a ? "won" : "lost";
      if (outcomeKey === "x2") return a >= h ? "won" : "lost";
      return "void";

    case "dnb":
      if (h === a) return "void";
      if (outcomeKey === "home") return h > a ? "won" : "lost";
      if (outcomeKey === "away") return a > h ? "won" : "lost";
      return "void";

    case "btts":
      if (outcomeKey === "yes") return h > 0 && a > 0 ? "won" : "lost";
      if (outcomeKey === "no") return h === 0 || a === 0 ? "won" : "lost";
      return "void";

    case "over_under_goals": {
      const [side, lineStr] = outcomeKey.split("_");
      const line = parseFloat(lineStr);
      if (!Number.isFinite(line)) return "void";
      if (side === "over") return total > line ? "won" : "lost";
      if (side === "under") return total < line ? "won" : "lost";
      return "void";
    }

    case "correct_score":
      return outcomeKey === `${h}-${a}` ? "won" : "lost";

    case "ht_result":
      if (outcomeKey === "ht_home") return htH > htA ? "won" : "lost";
      if (outcomeKey === "ht_draw") return htH === htA ? "won" : "lost";
      if (outcomeKey === "ht_away") return htA > htH ? "won" : "lost";
      return "void";

    case "ht_ft": {
      const htCode = htH > htA ? "1" : htH === htA ? "x" : "2";
      const ftCode = h > a ? "1" : h === a ? "x" : "2";
      return outcomeKey === `${htCode}/${ftCode}` ? "won" : "lost";
    }

    case "first_team_score": {
      const first = result.firstTeamToScore ?? (total === 0 ? "none" : h >= a ? "home" : "away");
      return outcomeKey === first ? "won" : "lost";
    }

    case "last_team_score": {
      const last = result.lastTeamToScore ?? (total === 0 ? "none" : a >= h ? "away" : "home");
      return outcomeKey === last ? "won" : "lost";
    }

    case "total_goals":
      if (outcomeKey === "0-1") return total <= 1 ? "won" : "lost";
      if (outcomeKey === "2-3") return total >= 2 && total <= 3 ? "won" : "lost";
      if (outcomeKey === "4+") return total >= 4 ? "won" : "lost";
      return "void";

    case "asian_handicap": {
      const [side, handicapStr] = outcomeKey.split("_");
      const handicap = parseFloat(handicapStr);
      if (!Number.isFinite(handicap)) return "void";
      const diff = side === "home" ? h + handicap - a : a + handicap - h;
      if (diff > 0) return "won";
      if (diff === 0) return "void";
      return "lost";
    }

    case "team_goals":
    case "home_team_goals":
    case "away_team_goals": {
      const m = outcomeKey.match(/^(home|away)_(over|under)_([0-9.]+)$/);
      if (!m) return "void";
      const teamScore = m[1] === "home" ? h : a;
      const line = parseFloat(m[3]);
      if (!Number.isFinite(line)) return "void";
      return m[2] === "over" ? (teamScore > line ? "won" : "lost") : teamScore < line ? "won" : "lost";
    }

    case "second_half_winner": {
      const h2 = Math.max(0, h - htH);
      const a2 = Math.max(0, a - htA);
      if (outcomeKey === "2h_home") return h2 > a2 ? "won" : "lost";
      if (outcomeKey === "2h_draw") return h2 === a2 ? "won" : "lost";
      if (outcomeKey === "2h_away") return a2 > h2 ? "won" : "lost";
      return "void";
    }

    case "double_chance_ht":
      if (outcomeKey === "1x") return htH >= htA ? "won" : "lost";
      if (outcomeKey === "12") return htH !== htA ? "won" : "lost";
      if (outcomeKey === "x2") return htA >= htH ? "won" : "lost";
      return "void";

    case "over_under_ht": {
      const [side, lineStr] = outcomeKey.split("_");
      const line = parseFloat(lineStr);
      const htTotal = htH + htA;
      if (!Number.isFinite(line)) return "void";
      return side === "over" ? (htTotal > line ? "won" : "lost") : htTotal < line ? "won" : "lost";
    }

    case "over_under_2h": {
      const [side, lineStr] = outcomeKey.split("_");
      const line = parseFloat(lineStr);
      const h2Total = Math.max(0, total - (htH + htA));
      if (!Number.isFinite(line)) return "void";
      return side === "over" ? (h2Total > line ? "won" : "lost") : h2Total < line ? "won" : "lost";
    }

    case "btts_ht":
      if (outcomeKey === "yes") return htH > 0 && htA > 0 ? "won" : "lost";
      if (outcomeKey === "no") return htH === 0 || htA === 0 ? "won" : "lost";
      return "void";

    case "btts_2h": {
      const h2 = Math.max(0, h - htH);
      const a2 = Math.max(0, a - htA);
      if (outcomeKey === "yes") return h2 > 0 && a2 > 0 ? "won" : "lost";
      if (outcomeKey === "no") return h2 === 0 || a2 === 0 ? "won" : "lost";
      return "void";
    }

    case "clean_sheet_home":
      if (outcomeKey === "yes") return a === 0 ? "won" : "lost";
      if (outcomeKey === "no") return a > 0 ? "won" : "lost";
      return "void";

    case "clean_sheet_away":
      if (outcomeKey === "yes") return h === 0 ? "won" : "lost";
      if (outcomeKey === "no") return h > 0 ? "won" : "lost";
      return "void";

    case "odd_even":
      if (outcomeKey === "odd") return total % 2 === 1 ? "won" : "lost";
      if (outcomeKey === "even") return total % 2 === 0 ? "won" : "lost";
      return "void";

    case "highest_scoring_half": {
      const t1 = htH + htA;
      const t2 = Math.max(0, total - t1);
      if (outcomeKey === "1h") return t1 > t2 ? "won" : "lost";
      if (outcomeKey === "2h") return t2 > t1 ? "won" : "lost";
      if (outcomeKey === "equal") return t1 === t2 ? "won" : "lost";
      return "void";
    }

    case "exact_goals":
      if (outcomeKey.endsWith("+")) {
        const minG = parseInt(outcomeKey.slice(0, -1), 10);
        return Number.isFinite(minG) ? (total >= minG ? "won" : "lost") : "void";
      }
      return outcomeKey === String(total) ? "won" : "lost";

    case "win_to_nil":
      if (outcomeKey === "home") return h > 0 && a === 0 ? "won" : "lost";
      if (outcomeKey === "away") return a > 0 && h === 0 ? "won" : "lost";
      return "void";

    case "result_btts": {
      const [side, yn] = outcomeKey.split("_");
      const bttsHit = h > 0 && a > 0;
      const sideHit = (side === "home" && h > a) || (side === "draw" && h === a) || (side === "away" && a > h);
      return sideHit && ((yn === "yes" && bttsHit) || (yn === "no" && !bttsHit)) ? "won" : "lost";
    }

    case "european_handicap": {
      const [side, hcpStr] = outcomeKey.split("_");
      const hcp = parseInt(hcpStr, 10);
      if (!Number.isFinite(hcp)) return "void";
      const adjH = h + hcp;
      if (side === "home") return adjH > a ? "won" : "lost";
      if (side === "draw") return adjH === a ? "won" : "lost";
      if (side === "away") return a > adjH ? "won" : "lost";
      return "void";
    }

    case "total_corners": {
      if (result.totalCorners == null) return "void";
      const [side, lineStr] = outcomeKey.split("_");
      const line = parseFloat(lineStr);
      if (!Number.isFinite(line)) return "void";
      return side === "over" ? (result.totalCorners > line ? "won" : "lost") : result.totalCorners < line ? "won" : "lost";
    }

    case "total_cards": {
      if (result.totalCards == null) return "void";
      const [side, lineStr] = outcomeKey.split("_");
      const line = parseFloat(lineStr);
      if (!Number.isFinite(line)) return "void";
      return side === "over" ? (result.totalCards > line ? "won" : "lost") : result.totalCards < line ? "won" : "lost";
    }

    default:
      return "void";
  }
}

/**
 * Settles a match and idempotently settles all affected open bets (single + accumulator).
 * Safe to invoke multiple times with the same result — never pays out twice.
 */
export async function settleMatchAndBets(input: VerifiedMatchResultInput): Promise<{
  matchId: number;
  settledBetsCount: number;
  totalPayoutCredited: number;
  details: Array<{ betId: number; outcome: string; payout: number }>;
}> {
  const db = await ensureDatabaseReady();

  const settledResult = await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;

    const [matchRow] = await dbTx
      .select()
      .from(matches)
      .where(eq(matches.id, input.matchId))
      .limit(1);

    if (!matchRow) {
      throw new BetValidationError("Match not found", 404);
    }

    // 1. Update Match verified result
    await dbTx
      .update(matches)
      .set({
        status: input.finalStatus,
        homeScore: input.homeScore,
        awayScore: input.awayScore,
        htHomeScore: input.htHomeScore ?? matchRow.htHomeScore,
        htAwayScore: input.htAwayScore ?? matchRow.htAwayScore,
        resultVerifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(matches.id, input.matchId));

    // 2. Evaluate all markets & selections for this match
    const matchMarkets = await dbTx
      .select()
      .from(markets)
      .where(eq(markets.matchId, input.matchId));

    const marketIds = matchMarkets.map((m) => m.id);
    const marketKeyById = new Map(matchMarkets.map((m) => [m.id, m.marketKey]));

    if (marketIds.length > 0) {
      await dbTx
        .update(markets)
        .set({
          status: input.finalStatus === "finished" ? "settled" : "void",
          updatedAt: new Date(),
        })
        .where(inArray(markets.id, marketIds));

      const matchSelections = await dbTx
        .select()
        .from(selections)
        .where(inArray(selections.marketId, marketIds));

      for (const sel of matchSelections) {
        const mKey = marketKeyById.get(sel.marketId) || "";
        const outcome = evaluateSelectionOutcome(mKey, sel.outcomeKey, input);
        await dbTx
          .update(selections)
          .set({ status: outcome, updatedAt: new Date() })
          .where(eq(selections.id, sel.id));

        await dbTx
          .update(betSelections)
          .set({ status: outcome, settledAt: new Date() })
          .where(eq(betSelections.selectionId, sel.id));
      }
    }

    // 3. Find every OPEN bet that references this match
    const affectedLinks = await dbTx
      .select({ betId: betSelections.betId })
      .from(betSelections)
      .where(eq(betSelections.matchId, input.matchId));

    const uniqueBetIds = Array.from(new Set(affectedLinks.map((l) => l.betId))).sort((a, b) => a - b);
    const settledDetails: Array<{
      betId: number;
      userId: number;
      stake: number;
      outcome: "won" | "lost" | "void";
      payout: number;
    }> = [];
    let totalPayoutCredited = 0;

    for (const betId of uniqueBetIds) {
      const [betRow] = await dbTx.select().from(bets).where(eq(bets.id, betId)).limit(1);
      if (!betRow || betRow.status !== "open") continue;

      // Check idempotency in settlements table
      const [existingSettlement] = await dbTx
        .select()
        .from(settlements)
        .where(eq(settlements.betId, betId))
        .limit(1);
      if (existingSettlement) continue;

      const legs = await dbTx
        .select()
        .from(betSelections)
        .where(eq(betSelections.betId, betId));

      const hasOpenLeg = legs.some((l) => l.status === "open");
      const hasLostLeg = legs.some((l) => l.status === "lost");

      // If any leg lost, accumulator/single is immediately lost; otherwise wait until no open legs remain
      if (!hasLostLeg && hasOpenLeg) continue;

      const stakeVal = parseFloat(betRow.stake);
      let outcome: "won" | "lost" | "void";
      let payout = 0;

      if (hasLostLeg) {
        outcome = "lost";
        payout = 0;
      } else {
        const wonLegs = legs.filter((l) => l.status === "won");
        if (wonLegs.length === 0) {
          // Every leg was voided -> refund original demo stake
          outcome = "void";
          payout = roundMoney(stakeVal);
        } else {
          // Void legs count as odds 1.00; multiply only won legs
          outcome = "won";
          const effectiveOdds = roundOdds(
            wonLegs.reduce((acc, l) => acc * parseFloat(l.oddsAtPlacement), 1)
          );
          payout = roundMoney(stakeVal * effectiveOdds);
        }
      }

      const settlementKey = `settle_bet_${betId}`;
      await dbTx.insert(settlements).values({
        settlementKey,
        betId,
        outcome,
        payoutAmount: payout.toFixed(2),
        resultSource: input.resultSource,
        settledByUserId: input.settledByUserId ?? null,
        payload: {
          matchId: input.matchId,
          finalStatus: input.finalStatus,
          score: `${input.homeScore}-${input.awayScore}`,
        },
      });

      await dbTx
        .update(bets)
        .set({
          status: outcome,
          payout: payout.toFixed(2),
          settledAt: new Date(),
        })
        .where(eq(bets.id, betId));

      if (payout > 0) {
        await mutateDemoWalletTx(dbTx, {
          userId: betRow.userId,
          amount: payout,
          direction: "credit",
          txType: outcome === "void" ? "bet_void_refund" : "bet_payout",
          idempotencyKey: `payout_${settlementKey}`,
          description:
            outcome === "void"
              ? `Demo Bet Void Refund · ${betRow.betCode}`
              : `Demo Bet Winnings · ${betRow.betCode}`,
          referenceType: "settlement",
          referenceId: settlementKey,
        });
        totalPayoutCredited = roundMoney(totalPayoutCredited + payout);
      }

      settledDetails.push({ betId, userId: betRow.userId, stake: stakeVal, outcome, payout });
    }

    return {
      matchId: input.matchId,
      settledBetsCount: settledDetails.length,
      totalPayoutCredited,
      details: settledDetails,
    };
  });

  // Record affiliate RevShare commissions idempotently for settled referred bets
  for (const d of settledResult.details) {
    try {
      await recordAffiliateRevShareForBet({
        userId: d.userId,
        betId: d.betId,
        stake: d.stake,
        payout: d.payout,
        outcome: d.outcome,
      });
    } catch {
      // Non-blocking affiliate tracking
    }
  }

  return {
    matchId: settledResult.matchId,
    settledBetsCount: settledResult.settledBetsCount,
    totalPayoutCredited: settledResult.totalPayoutCredited,
    details: settledResult.details.map((d) => ({
      betId: d.betId,
      outcome: d.outcome,
      payout: d.payout,
    })),
  };
}

export async function getUserBetsHistory(userId: number, statusFilter?: string) {
  const db = await ensureDatabaseReady();
  const conditions = [eq(bets.userId, userId)];
  if (statusFilter && statusFilter !== "all") {
    conditions.push(eq(bets.status, statusFilter));
  }

  const betRows = await db
    .select()
    .from(bets)
    .where(and(...conditions))
    .orderBy(desc(bets.placedAt))
    .limit(100);

  if (betRows.length === 0) return [];

  const betIds = betRows.map((b) => b.id);
  const legRows = await db
    .select()
    .from(betSelections)
    .where(inArray(betSelections.betId, betIds));

  const legsByBet = new Map<number, typeof legRows>();
  for (const leg of legRows) {
    const arr = legsByBet.get(leg.betId) || [];
    arr.push(leg);
    legsByBet.set(leg.betId, arr);
  }

  return betRows.map((b) => ({
    id: b.id,
    betCode: b.betCode,
    betType: b.betType,
    stake: parseFloat(b.stake),
    totalOdds: parseFloat(b.totalOdds),
    potentialReturn: parseFloat(b.potentialReturn),
    payout: parseFloat(b.payout),
    currency: b.currency,
    status: b.status,
    placedAt: b.placedAt.toISOString(),
    settledAt: b.settledAt ? b.settledAt.toISOString() : null,
    selections: (legsByBet.get(b.id) || []).map((l) => ({
      id: l.id,
      matchId: l.matchId,
      matchTitle: l.matchTitle,
      marketName: l.marketName,
      selectionLabel: l.selectionLabel,
      oddsAtPlacement: parseFloat(l.oddsAtPlacement),
      status: l.status,
    })),
  }));
}

export { WalletError };
