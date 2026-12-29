import crypto from "node:crypto";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { ensureDatabaseReady, type AppDatabase } from "@/db";
import {
  auditLogs,
  bets,
  betSelections,
  competitions,
  countries,
  markets,
  matches,
  responsibleGamblingLimits,
  selections,
  settlements,
  teams,
  users,
  wallets,
  walletTransactions,
} from "@/db/schema";
import { mutateDemoWalletTx, WalletError } from "@/lib/wallet/service";
import { recordAffiliateRevShareForBet } from "@/lib/affiliates/service";
import {
  isMatchResultEffectivelyDecided,
  LIVE_MAX_OPEN_ODDS,
  LIVE_MIN_OPEN_ODDS,
  RESULT_MARKET_KEYS,
} from "@/lib/providers/sports/live-odds-pricing";
import { calculateWinningTax, roundMoney, roundOdds } from "@/lib/utils";

export const MIN_DEMO_STAKE_TZS = 260;
export const MAX_DEMO_STAKE_TZS = 7_000_000;
export const MAX_ACCUMULATOR_LEGS = 20;

export function getMinBetStake(currency?: string): number {
  const c = (currency || "TZS").toUpperCase();
  if (c === "KES") return 15;
  if (c === "UGX") return 370;
  return MIN_DEMO_STAKE_TZS;
}

export interface PlaceBetRequest {
  userId: number;
  walletId?: number;
  currency?: string;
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

  const minStake = getMinBetStake(req.currency);
  if (!Number.isFinite(safeStake) || safeStake < minStake) {
    throw new BetValidationError(`Minimum bet amount: ${minStake}`);
  }
  if (safeStake > MAX_DEMO_STAKE_TZS) {
    throw new BetValidationError(
      `Stake must be between ${req.currency || "TZS"} ${minStake.toLocaleString()} and ${req.currency || "TZS"} ${MAX_DEMO_STAKE_TZS.toLocaleString()}.`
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
        outcomeKey: selections.outcomeKey,
        line: selections.line,
        selectionLabel: selections.label,
        selectionOdds: selections.odds,
        selectionStatus: selections.status,
        marketId: markets.id,
        marketKey: markets.marketKey,
        marketName: markets.name,
        marketStatus: markets.status,
        matchId: matches.id,
        matchStatus: matches.status,
        kickoffAt: matches.kickoffAt,
        updatedAt: matches.updatedAt,
        isDemoData: matches.isDemoData,
        homeScore: matches.homeScore,
        awayScore: matches.awayScore,
        clockMinute: matches.clockMinute,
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
      if (
        !s.isDemoData &&
        s.matchStatus === "scheduled" &&
        s.kickoffAt &&
        s.kickoffAt.getTime() < Date.now() - 2 * 60 * 1000
      ) {
        throw new BetValidationError("This match has already kicked off or finished.", 400, {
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

      // Live sportsbook safety & anti-arbitrage validation (defense-in-depth)
      if (s.matchStatus === "live" || s.matchStatus === "halftime") {
        if (!s.isDemoData) {
          const nowMs = Date.now();
          const lastSyncMs = s.updatedAt ? s.updatedAt.getTime() : 0;
          const kickoffMs = s.kickoffAt ? s.kickoffAt.getTime() : nowMs;
          const elapsedSinceKickoffMin = (nowMs - kickoffMs) / 60_000;

          if (nowMs - lastSyncMs > 5 * 60 * 1000) {
            throw new BetValidationError(
              "Live feed for this match is paused or the match has ended. Betting is closed.",
              400,
              { updatedSelections }
            );
          }
          if (
            elapsedSinceKickoffMin > 180 ||
            (elapsedSinceKickoffMin > 145 && (s.clockMinute ?? 0) >= 70)
          ) {
            throw new BetValidationError(
              "This match has likely finished. Live betting is closed.",
              400,
              { updatedSelections }
            );
          }
          if (s.matchStatus === "live" && (s.clockMinute ?? 0) >= 90) {
            throw new BetValidationError(
              "Match is in final stoppage time. Live betting is closed.",
              400,
              { updatedSelections }
            );
          }
        }

        const totalGoals = (s.homeScore ?? 0) + (s.awayScore ?? 0);
        const pastFirstHalf = s.matchStatus === "halftime" || (s.clockMinute ?? 0) >= 45;
        const resultDecided = isMatchResultEffectivelyDecided(
          s.homeScore ?? 0,
          s.awayScore ?? 0,
          s.clockMinute,
          s.matchStatus
        );
        if (resultDecided && RESULT_MARKET_KEYS.has(s.marketKey)) {
          throw new BetValidationError(
            `Market "${s.marketName}" is suspended because the match result is already effectively decided.`,
            400,
            { updatedSelections }
          );
        }
        if (currentOdds < LIVE_MIN_OPEN_ODDS || currentOdds > LIVE_MAX_OPEN_ODDS) {
          throw new BetValidationError(
            `Market "${s.marketName}" is suspended at extreme live odds.`,
            400,
            { updatedSelections }
          );
        }
        const isImpossibleLiveLine =
          (pastFirstHalf &&
            ["ht_result", "double_chance_ht", "over_under_ht", "btts_ht"].includes(s.marketKey)) ||
          (s.marketKey === "btts" && (s.homeScore ?? 0) > 0 && (s.awayScore ?? 0) > 0) ||
          (s.marketKey === "clean_sheet_home" && (s.awayScore ?? 0) > 0) ||
          (s.marketKey === "clean_sheet_away" && (s.homeScore ?? 0) > 0) ||
          (s.marketKey === "first_team_score" && totalGoals > 0) ||
          (s.marketKey === "over_under_goals" &&
            s.line !== null &&
            Number.isFinite(parseFloat(s.line)) &&
            parseFloat(s.line) < totalGoals) ||
          (s.marketKey === "correct_score" &&
            (() => {
              const parts = s.outcomeKey.split("-").map((n) => parseInt(n, 10));
              return (
                parts.length === 2 &&
                Number.isFinite(parts[0]) &&
                Number.isFinite(parts[1]) &&
                (parts[0] < (s.homeScore ?? 0) || parts[1] < (s.awayScore ?? 0))
              );
            })());

        if (isImpossibleLiveLine) {
          throw new BetValidationError(
            `Market "${s.marketName}" is closed for this live score.`,
            400,
            { updatedSelections }
          );
        }

        if (s.marketKey === "double_chance") {
          const live1x2Rows = await dbTx
            .select({ outcomeKey: selections.outcomeKey, odds: selections.odds })
            .from(selections)
            .innerJoin(markets, eq(selections.marketId, markets.id))
            .where(
              and(
                eq(markets.matchId, s.matchId),
                eq(markets.marketKey, "1x2"),
                eq(markets.status, "open"),
                eq(selections.status, "open")
              )
            );
          const oddMap = new Map(live1x2Rows.map((r) => [r.outcomeKey, parseFloat(r.odds)]));
          const cap =
            s.outcomeKey === "1x"
              ? Math.min(oddMap.get("home") ?? Infinity, oddMap.get("draw") ?? Infinity)
              : s.outcomeKey === "12"
              ? Math.min(oddMap.get("home") ?? Infinity, oddMap.get("away") ?? Infinity)
              : s.outcomeKey === "x2"
              ? Math.min(oddMap.get("draw") ?? Infinity, oddMap.get("away") ?? Infinity)
              : Infinity;

          if (Number.isFinite(cap) && currentOdds > Math.max(1.01, cap)) {
            throw new BetValidationError(
              `Market "${s.marketName}" odds are stale or updating. Please try another market.`,
              400,
              { updatedSelections }
            );
          }
        }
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
      const { totalOdds, potentialReturn: grossPotentialReturn } = calculateAccumulatorReturn(
        safeStake,
        validLegs.map((l) => l.currentOdds)
      );
      const { netPayout: potentialReturn } = calculateWinningTax(
        safeStake,
        grossPotentialReturn,
        req.currency
      );
      const betCode = generateBetCode();

      const walletMutation = await mutateDemoWalletTx(dbTx, {
        userId: req.userId,
        walletId: req.walletId,
        currency: req.currency,
        amount: safeStake,
        direction: "debit",
        txType: "bet_stake",
        idempotencyKey: `bet_stake_${betCode}`,
        description: `Accumulator Bet (${validLegs.length} legs) · ${betCode}`,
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
          currency: walletMutation.currency,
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
        const grossPotentialReturn = roundMoney(safeStake * leg.currentOdds);
        const { netPayout: potentialReturn } = calculateWinningTax(
          safeStake,
          grossPotentialReturn,
          req.currency
        );

        const walletMutation = await mutateDemoWalletTx(dbTx, {
          userId: req.userId,
          walletId: req.walletId,
          currency: req.currency,
          amount: safeStake,
          direction: "debit",
          txType: "bet_stake",
          idempotencyKey: `bet_stake_${betCode}`,
          description: `Single Bet (${leg.matchTitle}) · ${betCode}`,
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
            currency: walletMutation.currency,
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
      currency: string;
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
      let grossPayout = 0;
      let taxAmount = 0;
      let taxAuthority: string | null = null;

      if (hasLostLeg) {
        outcome = "lost";
        payout = 0;
      } else {
        const wonLegs = legs.filter((l) => l.status === "won");
        if (wonLegs.length === 0) {
          // Every leg was voided -> refund full original stake (untaxed)
          outcome = "void";
          payout = roundMoney(stakeVal);
          grossPayout = payout;
        } else {
          // Void legs count as odds 1.00; multiply only won legs, then deduct 10% TRA/KRA/URA tax on winnings
          outcome = "won";
          const effectiveOdds = roundOdds(
            wonLegs.reduce((acc, l) => acc * parseFloat(l.oddsAtPlacement), 1)
          );
          grossPayout = roundMoney(stakeVal * effectiveOdds);
          const taxInfo = calculateWinningTax(stakeVal, grossPayout, betRow.currency);
          taxAmount = taxInfo.taxAmount;
          taxAuthority = taxInfo.label;
          payout = taxInfo.netPayout;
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
          ...(taxAmount > 0 ? { grossPayout, taxAmount, taxAuthority } : {}),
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
          walletId: betRow.walletId,
          currency: betRow.currency,
          amount: payout,
          direction: "credit",
          txType: outcome === "void" ? "bet_void_refund" : "bet_payout",
          idempotencyKey: `payout_${settlementKey}`,
          description:
            outcome === "void"
              ? `Bet Void Refund · ${betRow.betCode}`
              : taxAmount > 0
              ? `Bet Winnings · ${betRow.betCode} (Less ${taxAuthority}: ${taxAmount.toFixed(2)})`
              : `Bet Winnings · ${betRow.betCode}`,
          referenceType: "settlement",
          referenceId: settlementKey,
        });
        totalPayoutCredited = roundMoney(totalPayoutCredited + payout);
      }

      settledDetails.push({
        betId,
        userId: betRow.userId,
        stake: stakeVal,
        outcome,
        payout,
        currency: betRow.currency,
      });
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
        currency: d.currency,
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

const CASHOUT_MARGIN = 0.95; // Standard 5% sportsbook cash-out margin

export interface CashOutQuote {
  available: boolean;
  amount: number;
  trend?: "up" | "down" | null;
  reason?: string;
}

function computeCashOutFromState(params: {
  betStatus: string;
  stake: number;
  potentialReturn: number;
  legs: Array<{
    selectionId: number;
    marketId: number;
    matchId: number;
    oddsAtPlacement: number;
    status: string;
  }>;
  liveSelections: Map<number, { odds: string; status: string }>;
  liveMarkets: Map<number, { status: string }>;
  liveMatches: Map<
    number,
    { status: string; clockMinute?: number | null; updatedAt?: Date | null; isDemoData?: boolean }
  >;
}): CashOutQuote {
  if (params.betStatus !== "open") {
    return { available: false, amount: 0, trend: null, reason: "Bet is already settled." };
  }
  if (params.legs.length === 0) {
    return { available: false, amount: 0, trend: null, reason: "No selections on ticket." };
  }
  if (params.legs.some((l) => l.status === "lost")) {
    return { available: false, amount: 0, trend: "down", reason: "A leg on this ticket has lost." };
  }

  const openLegs = params.legs.filter((l) => l.status === "open");
  if (openLegs.length === 0) {
    return { available: false, amount: 0, trend: null, reason: "All legs are awaiting final settlement." };
  }

  let bookedNonVoidOdds = 1;
  let remainingLiveOdds = 1;

  for (const leg of params.legs) {
    if (leg.status === "void") continue;
    bookedNonVoidOdds *= leg.oddsAtPlacement;

    if (leg.status === "open") {
      const mRow = params.liveMatches.get(leg.matchId);
      if (!mRow || !["scheduled", "live", "halftime"].includes(mRow.status)) {
        return {
          available: false,
          amount: 0,
          trend: null,
          reason: "Match is finished or suspended.",
        };
      }
      if (!mRow.isDemoData && (mRow.status === "live" || mRow.status === "halftime")) {
        const lastSyncMs = mRow.updatedAt ? mRow.updatedAt.getTime() : 0;
        if (lastSyncMs > 0 && Date.now() - lastSyncMs > 5 * 60 * 1000) {
          return {
            available: false,
            amount: 0,
            trend: null,
            reason: "Live feed is paused. Cash Out is temporarily locked.",
          };
        }
        if (mRow.status === "live" && (mRow.clockMinute ?? 0) >= 90) {
          return {
            available: false,
            amount: 0,
            trend: null,
            reason: "Match is in final stoppage time. Cash Out is locked.",
          };
        }
      }
      const mkRow = params.liveMarkets.get(leg.marketId);
      const selRow = params.liveSelections.get(leg.selectionId);
      if (!mkRow || mkRow.status !== "open" || !selRow || selRow.status !== "open") {
        return {
          available: false,
          amount: 0,
          trend: null,
          reason: "Market is temporarily suspended.",
        };
      }
      const liveOdd = parseFloat(selRow.odds);
      if (!Number.isFinite(liveOdd) || liveOdd < 1.01) {
        return {
          available: false,
          amount: 0,
          trend: null,
          reason: "Live odds unavailable.",
        };
      }
      remainingLiveOdds *= liveOdd;
    }
  }

  // Fair value = stake * (booked odds across non-void legs / live odds of still-open legs)
  const fairValue = params.stake * (bookedNonVoidOdds / remainingLiveOdds);
  const rawOffer = fairValue * CASHOUT_MARGIN;
  const maxAllowed = Math.max(params.stake * 0.05, params.potentialReturn * 0.98);
  const minAllowed = Math.max(1, params.stake * 0.05);
  const trend: "up" | "down" | null =
    fairValue > params.stake * 1.01
      ? "up"
      : fairValue < params.stake * 0.99
      ? "down"
      : null;

  if (!Number.isFinite(rawOffer) || rawOffer < minAllowed) {
    return {
      available: false,
      amount: 0,
      trend: "down",
      reason: "Cash Out offer currently below minimum.",
    };
  }

  return {
    available: true,
    amount: roundMoney(Math.min(rawOffer, maxAllowed)),
    trend,
  };
}

/**
 * Executes an atomic, idempotent Cash Out for an open football bet:
 * - Locks `bets` row (`FOR UPDATE`), verifies ownership & open status
 * - Re-computes live offer server-side from current DB odds & market statuses
 * - Inserts `settlements` row (`outcome: 'cashed_out'`) + marks bet `cashed_out`
 * - Atomically credits `bets.wallet_id` with `tx_type = 'bet_cashout'`
 */
export async function executeBetCashOut(params: {
  userId: number;
  betId: number;
  expectedAmount?: number;
  ipAddress?: string;
}): Promise<{
  betId: number;
  betCode: string;
  cashOutAmount: number;
  currency: string;
  newBalance: number;
}> {
  const db = await ensureDatabaseReady();

  const cashoutResult = await db.transaction(async (tx) => {
    const dbTx = tx as unknown as AppDatabase;

    // 1. Lock bet row exclusively to prevent race with match settlement or double cashout
    const lockedBet = await dbTx.execute(
      sql`SELECT id, bet_code, user_id, wallet_id, stake, potential_return, currency, status
          FROM bets
          WHERE id = ${params.betId}
          FOR UPDATE`
    );
    const betRow = (
      lockedBet.rows as Array<{
        id: number;
        bet_code: string;
        user_id: number;
        wallet_id: number;
        stake: string;
        potential_return: string;
        currency: string;
        status: string;
      }>
    )[0];

    if (!betRow || Number(betRow.user_id) !== params.userId) {
      throw new BetValidationError("Bet ticket not found.", 404);
    }
    if (betRow.status !== "open") {
      throw new BetValidationError(`Cannot cash out a bet that is already ${betRow.status}.`, 409);
    }

    const [existingSettlement] = await dbTx
      .select({ id: settlements.id })
      .from(settlements)
      .where(eq(settlements.betId, params.betId))
      .limit(1);
    if (existingSettlement) {
      throw new BetValidationError("Bet is already settled.", 409);
    }

    const legRows = await dbTx
      .select()
      .from(betSelections)
      .where(eq(betSelections.betId, params.betId));

    const selectionIds = Array.from(new Set(legRows.map((l) => l.selectionId)));
    const marketIds = Array.from(new Set(legRows.map((l) => l.marketId)));
    const matchIds = Array.from(new Set(legRows.map((l) => l.matchId)));

    const [selRows, mkRows, matchRows] = await Promise.all([
      selectionIds.length > 0
        ? dbTx.select().from(selections).where(inArray(selections.id, selectionIds))
        : Promise.resolve([]),
      marketIds.length > 0
        ? dbTx.select().from(markets).where(inArray(markets.id, marketIds))
        : Promise.resolve([]),
      matchIds.length > 0
        ? dbTx.select().from(matches).where(inArray(matches.id, matchIds))
        : Promise.resolve([]),
    ]);

    const quote = computeCashOutFromState({
      betStatus: betRow.status,
      stake: parseFloat(betRow.stake),
      potentialReturn: parseFloat(betRow.potential_return),
      legs: legRows.map((l) => ({
        selectionId: l.selectionId,
        marketId: l.marketId,
        matchId: l.matchId,
        oddsAtPlacement: parseFloat(l.oddsAtPlacement),
        status: l.status,
      })),
      liveSelections: new Map(selRows.map((s) => [s.id, { odds: s.odds, status: s.status }])),
      liveMarkets: new Map(mkRows.map((m) => [m.id, { status: m.status }])),
      liveMatches: new Map(
        matchRows.map((m) => [
          m.id,
          {
            status: m.status,
            clockMinute: m.clockMinute,
            updatedAt: m.updatedAt,
            isDemoData: m.isDemoData,
          },
        ])
      ),
    });

    if (!quote.available || quote.amount <= 0) {
      throw new BetValidationError(quote.reason || "Cash Out is currently unavailable.", 409);
    }

    // Reject cleanly if live offer dropped more than 2% below what the user saw
    if (
      typeof params.expectedAmount === "number" &&
      params.expectedAmount > 0 &&
      quote.amount < params.expectedAmount * 0.98
    ) {
      throw new BetValidationError(
        `Cash Out offer changed to ${betRow.currency} ${quote.amount.toLocaleString()}. Please confirm the updated amount.`,
        409,
        { offerChanged: true, currentOffer: quote.amount }
      );
    }

    const settlementKey = `cashout_bet_${params.betId}`;
    await dbTx.insert(settlements).values({
      settlementKey,
      betId: params.betId,
      outcome: "cashed_out",
      payoutAmount: quote.amount.toFixed(2),
      resultSource: "user_cashout",
      settledByUserId: params.userId,
      payload: {
        betCode: betRow.bet_code,
        cashOutAmount: quote.amount,
        stake: parseFloat(betRow.stake),
      },
    });

    await dbTx
      .update(bets)
      .set({
        status: "cashed_out",
        payout: quote.amount.toFixed(2),
        settledAt: new Date(),
      })
      .where(eq(bets.id, params.betId));

    // Lock the exact wallet that funded this bet and credit the cash-out amount
    const lockedWallet = await dbTx.execute(
      sql`SELECT id, balance, currency FROM wallets WHERE id = ${Number(betRow.wallet_id)} FOR UPDATE`
    );
    const wRow = (
      lockedWallet.rows as Array<{ id: number; balance: string; currency: string }>
    )[0];
    if (!wRow) throw new WalletError("Bet wallet not found.", 404);

    const before = roundMoney(parseFloat(wRow.balance));
    const after = roundMoney(before + quote.amount);

    await dbTx
      .update(wallets)
      .set({ balance: after.toFixed(2), updatedAt: new Date() })
      .where(eq(wallets.id, wRow.id));

    await dbTx.insert(walletTransactions).values({
      walletId: wRow.id,
      userId: params.userId,
      txType: "bet_cashout",
      amount: quote.amount.toFixed(2),
      balanceBefore: before.toFixed(2),
      balanceAfter: after.toFixed(2),
      referenceType: "cashout",
      referenceId: settlementKey,
      idempotencyKey: `cashout_payout_${params.betId}`,
      description: `Cash Out · ${betRow.bet_code}`,
      metadata: {
        betId: params.betId,
        betCode: betRow.bet_code,
        cashOutAmount: quote.amount,
        currency: betRow.currency,
      },
    });

    await dbTx.insert(auditLogs).values({
      userId: params.userId,
      action: "bet.cashout",
      entityType: "bet",
      entityId: String(params.betId),
      ipAddress: params.ipAddress ?? null,
      details: {
        betCode: betRow.bet_code,
        stake: parseFloat(betRow.stake),
        cashOutAmount: quote.amount,
        currency: betRow.currency,
      },
    });

    return {
      betId: params.betId,
      betCode: betRow.bet_code,
      stake: parseFloat(betRow.stake),
      cashOutAmount: quote.amount,
      currency: betRow.currency,
      newBalance: after,
    };
  });

  // Record affiliate RevShare NGR (stake - cashout) idempotently for cashed-out bets
  try {
    await recordAffiliateRevShareForBet({
      userId: params.userId,
      betId: cashoutResult.betId,
      stake: cashoutResult.stake,
      payout: cashoutResult.cashOutAmount,
      outcome: cashoutResult.cashOutAmount >= cashoutResult.stake ? "won" : "lost",
      currency: cashoutResult.currency,
    });
  } catch {
    // Non-blocking affiliate tracking
  }

  return {
    betId: cashoutResult.betId,
    betCode: cashoutResult.betCode,
    cashOutAmount: cashoutResult.cashOutAmount,
    currency: cashoutResult.currency,
    newBalance: cashoutResult.newBalance,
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

  // Batch-load live selections/markets for open bets (for Cash Out quotes) and ALL matches/competitions/teams for rich Bet History detail view
  const openBetIds = new Set(betRows.filter((b) => b.status === "open").map((b) => b.id));
  const openLegRows = legRows.filter((l) => openBetIds.has(l.betId));
  const selIds = Array.from(new Set(openLegRows.map((l) => l.selectionId)));
  const mkIds = Array.from(new Set(openLegRows.map((l) => l.marketId)));
  const allMatchIds = Array.from(new Set(legRows.map((l) => l.matchId)));

  const [liveSelRows, liveMkRows, allMatchRows] = await Promise.all([
    selIds.length > 0
      ? db.select().from(selections).where(inArray(selections.id, selIds))
      : Promise.resolve([]),
    mkIds.length > 0
      ? db.select().from(markets).where(inArray(markets.id, mkIds))
      : Promise.resolve([]),
    allMatchIds.length > 0
      ? db.select().from(matches).where(inArray(matches.id, allMatchIds))
      : Promise.resolve([]),
  ]);

  const compIds = Array.from(new Set(allMatchRows.map((m) => m.competitionId)));
  const teamIds = Array.from(
    new Set(allMatchRows.flatMap((m) => [m.homeTeamId, m.awayTeamId]))
  );

  const [compRows, teamRows] = await Promise.all([
    compIds.length > 0
      ? db.select().from(competitions).where(inArray(competitions.id, compIds))
      : Promise.resolve([]),
    teamIds.length > 0
      ? db.select().from(teams).where(inArray(teams.id, teamIds))
      : Promise.resolve([]),
  ]);

  const countryIds = Array.from(new Set(compRows.map((c) => c.countryId)));
  const countryRows =
    countryIds.length > 0
      ? await db.select().from(countries).where(inArray(countries.id, countryIds))
      : [];

  const liveSelMap = new Map(liveSelRows.map((s) => [s.id, { odds: s.odds, status: s.status }]));
  const liveMkMap = new Map(liveMkRows.map((m) => [m.id, { status: m.status }]));
  const matchMap = new Map(allMatchRows.map((m) => [m.id, m]));
  const liveMatchMap = new Map(
    allMatchRows.map((m) => [
      m.id,
      {
        status: m.status,
        clockMinute: m.clockMinute,
        updatedAt: m.updatedAt,
        isDemoData: m.isDemoData,
      },
    ])
  );
  const compMap = new Map(compRows.map((c) => [c.id, c]));
  const countryMap = new Map(countryRows.map((c) => [c.id, c]));
  const teamMap = new Map(teamRows.map((t) => [t.id, t]));

  const formatSportLabel = (slug?: string | null) => {
    if (!slug) return "Football";
    return slug
      .split(/[-_]+/)
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
      .join(" ");
  };

  return betRows.map((b) => {
    const bLegs = legsByBet.get(b.id) || [];
    const stakeNum = parseFloat(b.stake);
    const potReturnNum = parseFloat(b.potentialReturn);
    const cashOut: CashOutQuote | null =
      b.status === "open"
        ? computeCashOutFromState({
            betStatus: b.status,
            stake: stakeNum,
            potentialReturn: potReturnNum,
            legs: bLegs.map((l) => ({
              selectionId: l.selectionId,
              marketId: l.marketId,
              matchId: l.matchId,
              oddsAtPlacement: parseFloat(l.oddsAtPlacement),
              status: l.status,
            })),
            liveSelections: liveSelMap,
            liveMarkets: liveMkMap,
            liveMatches: liveMatchMap,
          })
        : null;

    return {
      id: b.id,
      betCode: b.betCode,
      betType: b.betType,
      stake: stakeNum,
      totalOdds: parseFloat(b.totalOdds),
      potentialReturn: potReturnNum,
      payout: parseFloat(b.payout),
      currency: b.currency,
      status: b.status,
      placedAt: b.placedAt.toISOString(),
      settledAt: b.settledAt ? b.settledAt.toISOString() : null,
      cashOut,
      selections: bLegs.map((l) => {
        const m = matchMap.get(l.matchId);
        const comp = m ? compMap.get(m.competitionId) : undefined;
        const country = comp ? countryMap.get(comp.countryId) : undefined;
        const homeTeamRow = m ? teamMap.get(m.homeTeamId) : undefined;
        const awayTeamRow = m ? teamMap.get(m.awayTeamId) : undefined;
        const titleParts = l.matchTitle.split(/\s+(?:vs\.?|[-—])\s+/i);

        return {
          id: l.id,
          matchId: l.matchId,
          matchTitle: l.matchTitle,
          marketName: l.marketName,
          selectionLabel: l.selectionLabel,
          oddsAtPlacement: parseFloat(l.oddsAtPlacement),
          status: l.status,
          sportName: formatSportLabel(comp?.sportSlug),
          countryName: country?.name || "International",
          competitionName: comp?.name || "League Match",
          homeTeam: homeTeamRow?.name || titleParts[0] || l.matchTitle,
          awayTeam: awayTeamRow?.name || titleParts[1] || "",
          kickoffAt: m ? m.kickoffAt.toISOString() : null,
          matchStatus: m?.status || null,
          clockMinute: m?.clockMinute ?? null,
          homeScore: m ? m.homeScore : null,
          awayScore: m ? m.awayScore : null,
          htHomeScore: m?.htHomeScore ?? null,
          htAwayScore: m?.htAwayScore ?? null,
        };
      }),
    };
  });
}

export { WalletError };
