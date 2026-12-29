import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { bets, betSelections, markets, matches, selections, teams } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

function generateShortBetCode(length = 8): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function resolvePublicOrigin(req: Request): string {
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || req.headers.get("host")?.split(",")[0]?.trim();
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (host && !host.startsWith("0.0.0.0") && !host.startsWith("[::]")) {
    const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
    return `${forwardedProto || (isLocal ? "http" : "https")}://${host}`;
  }
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  return "https://1whf.cc";
}

const createShareSchema = z.object({
  mode: z.enum(["single", "accumulator"]).default("single"),
  selectionIds: z.array(z.number().int().positive()).min(1).max(20).optional(),
  betId: z.number().int().positive().optional(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const raw = await req.json().catch(() => ({}));
  const parsed = createShareSchema.safeParse(raw);
  if (!parsed.success || (!parsed.data.selectionIds?.length && !parsed.data.betId)) {
    return NextResponse.json(
      { error: "Select at least one outcome or placed bet to generate a share code." },
      { status: 400 }
    );
  }

  const db = await ensureDatabaseReady();
  const user = await getCurrentUser();

  let uniqueIds: number[] = [];
  let requestedMode: "single" | "accumulator" = parsed.data.mode;

  if (parsed.data.betId) {
    const [placed] = await db
      .select({ id: bets.id, betType: bets.betType })
      .from(bets)
      .where(eq(bets.id, parsed.data.betId))
      .limit(1);
    if (!placed) {
      return NextResponse.json({ error: "Placed bet not found." }, { status: 404 });
    }
    requestedMode = placed.betType === "accumulator" ? "accumulator" : "single";
    const legs = await db
      .select({ selectionId: betSelections.selectionId })
      .from(betSelections)
      .where(eq(betSelections.betId, placed.id));
    uniqueIds = Array.from(new Set(legs.map((l) => l.selectionId)));
  } else {
    uniqueIds = Array.from(new Set(parsed.data.selectionIds || []));
  }

  // Verify the selections exist
  const validRows = await db
    .select({ id: selections.id })
    .from(selections)
    .where(inArray(selections.id, uniqueIds));

  if (validRows.length === 0) {
    return NextResponse.json(
      { error: "No valid selections found for this bet slip." },
      { status: 400 }
    );
  }

  const validIds = validRows.map((r) => r.id);
  const betType = validIds.length > 1 ? requestedMode : "single";

  let code = "";
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateShortBetCode(8);
    const existing = await db.execute(
      sql`SELECT code FROM shared_bet_codes WHERE code = ${candidate} LIMIT 1`
    );
    if (existing.rows.length === 0) {
      code = candidate;
      break;
    }
  }
  if (!code) code = generateShortBetCode(10);

  await db.execute(
    sql`INSERT INTO shared_bet_codes (code, bet_type, selection_ids, created_by_user_id)
        VALUES (${code}, ${betType}, ${JSON.stringify(validIds)}::jsonb, ${user?.id ?? null})`
  );

  const cleanOrigin = resolvePublicOrigin(req);

  return NextResponse.json({
    ok: true,
    code,
    shareUrl: `${cleanOrigin}/football?betcode=${encodeURIComponent(code)}`,
  });
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawCode = searchParams.get("code")?.trim() || "";
  if (!rawCode || rawCode.length > 32) {
    return NextResponse.json({ error: "Enter a valid bet code." }, { status: 400 });
  }

  const db = await ensureDatabaseReady();

  // 1. Check shared_bet_codes (exact match first, then case-insensitive fallback)
  let shareRes = await db.execute(
    sql`SELECT code, bet_type, selection_ids FROM shared_bet_codes WHERE code = ${rawCode} LIMIT 1`
  );
  if (shareRes.rows.length === 0) {
    shareRes = await db.execute(
      sql`SELECT code, bet_type, selection_ids FROM shared_bet_codes WHERE LOWER(code) = LOWER(${rawCode}) LIMIT 1`
    );
  }

  let selectionIds: number[] = [];
  let betType: "single" | "accumulator" = "single";
  let resolvedCode = rawCode;

  if (shareRes.rows.length > 0) {
    const row = shareRes.rows[0] as {
      code: string;
      bet_type: string;
      selection_ids: number[] | string;
    };
    resolvedCode = row.code;
    betType = row.bet_type === "accumulator" ? "accumulator" : "single";
    const parsedIds =
      typeof row.selection_ids === "string"
        ? JSON.parse(row.selection_ids)
        : row.selection_ids;
    if (Array.isArray(parsedIds)) {
      selectionIds = parsedIds.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
    }
  } else {
    // 2. Fallback: look up an already-placed bet code (e.g. 1WTZ-...)
    const [placedBet] = await db
      .select({ id: bets.id, betCode: bets.betCode, betType: bets.betType })
      .from(bets)
      .where(eq(bets.betCode, rawCode.toUpperCase()))
      .limit(1);

    if (placedBet) {
      resolvedCode = placedBet.betCode;
      betType = placedBet.betType === "accumulator" ? "accumulator" : "single";
      const legRows = await db
        .select({ selectionId: betSelections.selectionId })
        .from(betSelections)
        .where(eq(betSelections.betId, placedBet.id));
      selectionIds = legRows.map((l) => l.selectionId);
    }
  }

  if (selectionIds.length === 0) {
    return NextResponse.json(
      { error: "Bet code not found. Please check the code and try again." },
      { status: 404 }
    );
  }

  // Hydrate selections with live odds & match info
  const dbRows = await db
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
    .where(inArray(selections.id, selectionIds));

  if (dbRows.length === 0) {
    return NextResponse.json(
      { error: "This bet code has expired — no matching events remain." },
      { status: 404 }
    );
  }

  const teamIds = Array.from(
    new Set(dbRows.flatMap((r) => [r.homeTeamId, r.awayTeamId]))
  );
  const teamRows = await db
    .select({ id: teams.id, name: teams.name })
    .from(teams)
    .where(inArray(teams.id, teamIds));
  const teamMap = new Map(teamRows.map((t) => [t.id, t.name]));

  const items = dbRows
    .filter((r) => ["scheduled", "live", "halftime"].includes(r.matchStatus))
    .map((r) => {
      const home = teamMap.get(r.homeTeamId) || "Home";
      const away = teamMap.get(r.awayTeamId) || "Away";
      const liveStatus =
        r.marketStatus !== "open" || r.selectionStatus !== "open"
          ? "suspended"
          : "open";
      return {
        selectionId: r.selectionId,
        matchId: r.matchId,
        marketId: r.marketId,
        matchTitle: `${home} - ${away}`,
        marketName: r.marketName,
        selectionLabel: r.selectionLabel,
        odds: parseFloat(r.selectionOdds),
        initialOdds: parseFloat(r.selectionOdds),
        status: liveStatus as "open" | "suspended",
        isLive: r.matchStatus === "live" || r.matchStatus === "halftime",
      };
    });

  if (items.length === 0) {
    return NextResponse.json(
      { error: "All matches in this bet code have already finished." },
      { status: 410 }
    );
  }

  return NextResponse.json({
    ok: true,
    code: resolvedCode,
    mode: items.length > 1 ? betType : "single",
    items,
  });
}
