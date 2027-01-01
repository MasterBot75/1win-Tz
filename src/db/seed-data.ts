import { eq } from "drizzle-orm";
import type { AppDatabase } from "./index";
import {
  adminActivityLogs,
  casinoCategories,
  casinoGameCategories,
  casinoGames,
  casinoProviders,
  competitions,
  countries,
  markets,
  matches,
  matchEvents,
  permissions,
  promotions,
  responsibleGamblingLimits,
  rolePermissions,
  roles,
  seasons,
  selections,
  teams,
  userProfiles,
  userRoles,
  users,
  wallets,
  walletTransactions,
} from "./schema";
import { generatePublicId, hashPassword } from "@/lib/auth/crypto";

interface MarketSeedDef {
  marketKey: string;
  name: string;
  category: string;
  displayOrder: number;
  selections: Array<{ outcomeKey: string; label: string; line?: string; odds: string }>;
}

function buildFootballMarkets(
  homeName: string,
  awayName: string,
  base: { home: number; draw: number; away: number }
): MarketSeedDef[] {
  const dc1X = Math.max(1.08, +(1 / (1 / base.home + 1 / base.draw)).toFixed(2));
  const dc12 = Math.max(1.08, +(1 / (1 / base.home + 1 / base.away)).toFixed(2));
  const dcX2 = Math.max(1.08, +(1 / (1 / base.draw + 1 / base.away)).toFixed(2));
  const dnbHome = Math.max(1.12, +(base.home * 0.72).toFixed(2));
  const dnbAway = Math.max(1.12, +(base.away * 0.72).toFixed(2));

  return [
    {
      marketKey: "1x2",
      name: "Match Result (1X2)",
      category: "main",
      displayOrder: 1,
      selections: [
        { outcomeKey: "home", label: `${homeName} (1)`, odds: base.home.toFixed(2) },
        { outcomeKey: "draw", label: "Draw (X)", odds: base.draw.toFixed(2) },
        { outcomeKey: "away", label: `${awayName} (2)`, odds: base.away.toFixed(2) },
      ],
    },
    {
      marketKey: "double_chance",
      name: "Double Chance",
      category: "main",
      displayOrder: 2,
      selections: [
        { outcomeKey: "1x", label: `${homeName} or Draw (1X)`, odds: dc1X.toFixed(2) },
        { outcomeKey: "12", label: `${homeName} or ${awayName} (12)`, odds: dc12.toFixed(2) },
        { outcomeKey: "x2", label: `Draw or ${awayName} (X2)`, odds: dcX2.toFixed(2) },
      ],
    },
    {
      marketKey: "dnb",
      name: "Draw No Bet",
      category: "main",
      displayOrder: 3,
      selections: [
        { outcomeKey: "home", label: `${homeName} (DNB)`, odds: dnbHome.toFixed(2) },
        { outcomeKey: "away", label: `${awayName} (DNB)`, odds: dnbAway.toFixed(2) },
      ],
    },
    {
      marketKey: "btts",
      name: "Both Teams To Score (BTTS)",
      category: "goals",
      displayOrder: 4,
      selections: [
        { outcomeKey: "yes", label: "Yes (GG)", odds: "1.78" },
        { outcomeKey: "no", label: "No (NG)", odds: "1.98" },
      ],
    },
    {
      marketKey: "over_under_goals",
      name: "Over / Under Goals",
      category: "goals",
      displayOrder: 5,
      selections: [
        { outcomeKey: "over_1.5", label: "Over 1.5", line: "1.5", odds: "1.30" },
        { outcomeKey: "under_1.5", label: "Under 1.5", line: "1.5", odds: "3.35" },
        { outcomeKey: "over_2.5", label: "Over 2.5", line: "2.5", odds: "1.92" },
        { outcomeKey: "under_2.5", label: "Under 2.5", line: "2.5", odds: "1.88" },
        { outcomeKey: "over_3.5", label: "Over 3.5", line: "3.5", odds: "3.20" },
        { outcomeKey: "under_3.5", label: "Under 3.5", line: "3.5", odds: "1.33" },
      ],
    },
    {
      marketKey: "correct_score",
      name: "Correct Score",
      category: "goals",
      displayOrder: 6,
      selections: [
        { outcomeKey: "1-0", label: "1 - 0", odds: "6.50" },
        { outcomeKey: "2-0", label: "2 - 0", odds: "8.50" },
        { outcomeKey: "2-1", label: "2 - 1", odds: "8.00" },
        { outcomeKey: "1-1", label: "1 - 1", odds: "6.20" },
        { outcomeKey: "0-0", label: "0 - 0", odds: "9.50" },
        { outcomeKey: "0-1", label: "0 - 1", odds: "9.00" },
        { outcomeKey: "1-2", label: "1 - 2", odds: "10.50" },
        { outcomeKey: "2-2", label: "2 - 2", odds: "13.00" },
      ],
    },
    {
      marketKey: "ht_result",
      name: "Half-Time Result",
      category: "halves",
      displayOrder: 7,
      selections: [
        { outcomeKey: "ht_home", label: `${homeName} (1st Half)`, odds: +(base.home * 1.32).toFixed(2) + "" },
        { outcomeKey: "ht_draw", label: "Draw (1st Half)", odds: "2.15" },
        { outcomeKey: "ht_away", label: `${awayName} (1st Half)`, odds: +(base.away * 1.32).toFixed(2) + "" },
      ],
    },
    {
      marketKey: "ht_ft",
      name: "Half-Time / Full-Time",
      category: "halves",
      displayOrder: 8,
      selections: [
        { outcomeKey: "1/1", label: `${homeName} / ${homeName}`, odds: "3.10" },
        { outcomeKey: "x/1", label: `Draw / ${homeName}`, odds: "4.80" },
        { outcomeKey: "x/x", label: "Draw / Draw", odds: "5.20" },
        { outcomeKey: "x/2", label: `Draw / ${awayName}`, odds: "6.40" },
        { outcomeKey: "2/2", label: `${awayName} / ${awayName}`, odds: "4.90" },
      ],
    },
    {
      marketKey: "first_team_score",
      name: "First Team To Score",
      category: "goals",
      displayOrder: 9,
      selections: [
        { outcomeKey: "home", label: homeName, odds: +(Math.max(1.3, base.home * 0.88)).toFixed(2) + "" },
        { outcomeKey: "none", label: "No Goal", odds: "9.50" },
        { outcomeKey: "away", label: awayName, odds: +(Math.max(1.3, base.away * 0.88)).toFixed(2) + "" },
      ],
    },
    {
      marketKey: "last_team_score",
      name: "Last Team To Score",
      category: "goals",
      displayOrder: 10,
      selections: [
        { outcomeKey: "home", label: homeName, odds: +(Math.max(1.32, base.home * 0.9)).toFixed(2) + "" },
        { outcomeKey: "none", label: "No Goal", odds: "9.50" },
        { outcomeKey: "away", label: awayName, odds: +(Math.max(1.32, base.away * 0.9)).toFixed(2) + "" },
      ],
    },
    {
      marketKey: "total_goals",
      name: "Total Goals Band",
      category: "goals",
      displayOrder: 11,
      selections: [
        { outcomeKey: "0-1", label: "0 - 1 Goals", odds: "3.25" },
        { outcomeKey: "2-3", label: "2 - 3 Goals", odds: "1.95" },
        { outcomeKey: "4+", label: "4+ Goals", odds: "3.15" },
      ],
    },
    {
      marketKey: "asian_handicap",
      name: "Asian Handicap",
      category: "handicaps",
      displayOrder: 12,
      selections: [
        { outcomeKey: "home_-0.5", label: `${homeName} -0.5`, line: "-0.5", odds: base.home.toFixed(2) },
        { outcomeKey: "away_+0.5", label: `${awayName} +0.5`, line: "+0.5", odds: dcX2.toFixed(2) },
        { outcomeKey: "home_-1.5", label: `${homeName} -1.5`, line: "-1.5", odds: +(base.home * 1.75).toFixed(2) + "" },
        { outcomeKey: "away_+1.5", label: `${awayName} +1.5`, line: "+1.5", odds: "1.34" },
      ],
    },
    {
      marketKey: "team_goals",
      name: "Team Goals (Over/Under 1.5)",
      category: "goals",
      displayOrder: 13,
      selections: [
        { outcomeKey: "home_over_1.5", label: `${homeName} Over 1.5`, line: "1.5", odds: "2.05" },
        { outcomeKey: "home_under_1.5", label: `${homeName} Under 1.5`, line: "1.5", odds: "1.72" },
        { outcomeKey: "away_over_1.5", label: `${awayName} Over 1.5`, line: "1.5", odds: "2.65" },
        { outcomeKey: "away_under_1.5", label: `${awayName} Under 1.5`, line: "1.5", odds: "1.45" },
      ],
    },
    {
      marketKey: "total_corners",
      name: "Total Corners (9.5)",
      category: "stats",
      displayOrder: 14,
      selections: [
        { outcomeKey: "over_9.5", label: "Over 9.5 Corners", line: "9.5", odds: "1.86" },
        { outcomeKey: "under_9.5", label: "Under 9.5 Corners", line: "9.5", odds: "1.90" },
      ],
    },
    {
      marketKey: "total_cards",
      name: "Total Cards (3.5)",
      category: "stats",
      displayOrder: 15,
      selections: [
        { outcomeKey: "over_3.5", label: "Over 3.5 Cards", line: "3.5", odds: "1.82" },
        { outcomeKey: "under_3.5", label: "Under 3.5 Cards", line: "3.5", odds: "1.94" },
      ],
    },
  ];
}

export async function seedDatabaseIfEmpty(db: AppDatabase): Promise<void> {
  // Check casinoProviders (NOT roles, because 0012_manager_dashboard.sql pre-seeds roles
  // before seedDatabaseIfEmpty() runs on a fresh PostgreSQL / Supabase database).
  const existingProviders = await db
    .select({ id: casinoProviders.id })
    .from(casinoProviders)
    .limit(1);
  if (existingProviders.length > 0) return;

  // 1. Seed Roles & Permissions (idempotent with SQL migrations 0012/0013)
  const roleDefs = [
    { code: "super_admin", name: "Super Admin", description: "Full unrestricted platform control" },
    { code: "administrator", name: "Administrator", description: "Platform operations & user management" },
    { code: "support_agent", name: "Support Agent", description: "User lookup, bet history, support" },
    { code: "sports_analyst", name: "Sports Analyst", description: "Competitions, markets, odds & settlement" },
    { code: "casino_manager", name: "Casino Manager", description: "Casino lobby, providers & demo catalog" },
    { code: "player", name: "Player", description: "Standard registered demo user" },
  ];

  await db.insert(roles).values(roleDefs).onConflictDoNothing();
  const allRoles = await db.select().from(roles);
  const roleByCode = new Map(allRoles.map((r) => [r.code, r.id]));

  const permDefs = [
    { code: "admin.overview", name: "View Admin Overview", module: "overview" },
    { code: "users.read", name: "View Users", module: "users" },
    { code: "users.manage", name: "Suspend & Activate Users", module: "users" },
    { code: "sports.read", name: "View Sports & Markets", module: "sports" },
    { code: "sports.manage", name: "Manage Matches, Markets & Settlement", module: "sports" },
    { code: "bets.read", name: "View Demo Bets", module: "bets" },
    { code: "casino.manage", name: "Manage Casino Lobby & Providers", module: "casino" },
    { code: "promotions.manage", name: "Create & Schedule Promotions", module: "promotions" },
    { code: "security.read", name: "View Audit & Admin Logs", module: "security" },
    { code: "security.roles", name: "Manage Admin Roles", module: "security" },
  ];

  await db.insert(permissions).values(permDefs).onConflictDoNothing();
  const allPerms = await db.select().from(permissions);
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));

  const rolePermMatrix: Record<string, string[]> = {
    super_admin: permDefs.map((p) => p.code),
    administrator: [
      "admin.overview",
      "users.read",
      "users.manage",
      "sports.read",
      "sports.manage",
      "bets.read",
      "casino.manage",
      "promotions.manage",
      "security.read",
    ],
    support_agent: ["admin.overview", "users.read", "bets.read"],
    sports_analyst: ["admin.overview", "sports.read", "sports.manage", "bets.read"],
    casino_manager: ["admin.overview", "casino.manage", "promotions.manage"],
  };

  for (const [rCode, pCodes] of Object.entries(rolePermMatrix)) {
    const rId = roleByCode.get(rCode);
    if (!rId) continue;
    for (const pCode of pCodes) {
      const pId = permByCode.get(pCode);
      if (pId) {
        await db.insert(rolePermissions).values({ roleId: rId, permissionId: pId }).onConflictDoNothing();
      }
    }
  }

  // 2. Seed Default Admin & Demo Player Accounts (idempotent)
  let [adminUser] = await db
    .select()
    .from(users)
    .where(eq(users.email, "admin@1wintz.demo"))
    .limit(1);

  if (!adminUser) {
    const [createdAdmin] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("usr"),
        username: "admin_tz",
        email: "admin@1wintz.demo",
        passwordHash: hashPassword("Admin1WinTZ!2026"),
        status: "active",
        emailVerifiedAt: new Date(),
        kycStatus: "verified",
        ageVerified: true,
      })
      .returning();
    adminUser = createdAdmin;

    await db
      .insert(userProfiles)
      .values({
        userId: adminUser.id,
        fullName: "1WIN TZ Operations Admin",
        phone: "+255700000001",
        countryCode: "TZ",
        currency: "TZS",
        locale: "en",
        timezone: "Africa/Dar_es_Salaam",
        city: "Dar es Salaam",
      })
      .onConflictDoNothing();

    await db
      .insert(userRoles)
      .values({
        userId: adminUser.id,
        roleId: roleByCode.get("super_admin")!,
      })
      .onConflictDoNothing();

    const [adminWallet] = await db
      .insert(wallets)
      .values({ userId: adminUser.id, walletType: "demo", currency: "TZS", balance: "1000000.00" })
      .returning();

    await db
      .insert(walletTransactions)
      .values({
        walletId: adminWallet.id,
        userId: adminUser.id,
        txType: "demo_credit_grant",
        amount: "1000000.00",
        balanceBefore: "0.00",
        balanceAfter: "1000000.00",
        idempotencyKey: `seed_grant_${adminUser.id}`,
        description: "Initial DEMO CREDITS — NO REAL MONEY",
      })
      .onConflictDoNothing();
  }

  let [playerUser] = await db
    .select()
    .from(users)
    .where(eq(users.email, "player@1wintz.demo"))
    .limit(1);

  if (!playerUser) {
    const [createdPlayer] = await db
      .insert(users)
      .values({
        publicId: generatePublicId("usr"),
        username: "juma_tz",
        email: "player@1wintz.demo",
        passwordHash: hashPassword("Player1WinTZ!2026"),
        status: "active",
        emailVerifiedAt: new Date(),
        kycStatus: "not_started",
        ageVerified: true,
      })
      .returning();
    playerUser = createdPlayer;

    await db
      .insert(userProfiles)
      .values({
        userId: playerUser.id,
        fullName: "Juma Mwanga",
        phone: "+255712345678",
        countryCode: "TZ",
        currency: "TZS",
        locale: "en",
        timezone: "Africa/Dar_es_Salaam",
        city: "Dar es Salaam",
      })
      .onConflictDoNothing();

    await db
      .insert(userRoles)
      .values({
        userId: playerUser.id,
        roleId: roleByCode.get("player")!,
      })
      .onConflictDoNothing();

    const [playerWallet] = await db
      .insert(wallets)
      .values({ userId: playerUser.id, walletType: "demo", currency: "TZS", balance: "500000.00" })
      .returning();

    await db
      .insert(walletTransactions)
      .values({
        walletId: playerWallet.id,
        userId: playerUser.id,
        txType: "demo_credit_grant",
        amount: "500000.00",
        balanceBefore: "0.00",
        balanceAfter: "500000.00",
        idempotencyKey: `seed_grant_${playerUser.id}`,
        description: "Welcome DEMO CREDITS — NO REAL MONEY",
      })
      .onConflictDoNothing();

    await db
      .insert(responsibleGamblingLimits)
      .values({
        userId: playerUser.id,
        dailyStakeLimit: "250000.00",
        weeklyStakeLimit: "1000000.00",
        realityCheckMinutes: 60,
      })
      .onConflictDoNothing();
  }

  // 3. Countries & Football Competitions (idempotent)
  const countryDefs = [
    { code: "TZ", name: "Tanzania", flagEmoji: "🇹🇿" },
    { code: "GB", name: "England", flagEmoji: "🏴󠁧󠁢󠁥󠁮󠁧󠁿" },
    { code: "EU", name: "Europe (UEFA)", flagEmoji: "🇪🇺" },
    { code: "ES", name: "Spain", flagEmoji: "🇪🇸" },
    { code: "DE", name: "Germany", flagEmoji: "🇩🇪" },
    { code: "IT", name: "Italy", flagEmoji: "🇮🇹" },
    { code: "FR", name: "France", flagEmoji: "🇫🇷" },
    { code: "AF", name: "Africa (CAF)", flagEmoji: "🌍" },
  ];

  await db.insert(countries).values(countryDefs).onConflictDoNothing();
  const insertedCountries = await db.select().from(countries);
  const countryByCode = new Map(insertedCountries.map((c) => [c.code, c.id]));

  const compDefs = [
    { slug: "tanzania-nbc-premier-league", name: "Tanzania NBC Premier League", country: "TZ", priority: 1, isPopular: true },
    { slug: "english-premier-league", name: "English Premier League", country: "GB", priority: 2, isPopular: true },
    { slug: "uefa-champions-league", name: "UEFA Champions League", country: "EU", priority: 3, isPopular: true },
    { slug: "caf-champions-league", name: "CAF Champions League", country: "AF", priority: 4, isPopular: true },
    { slug: "la-liga", name: "La Liga", country: "ES", priority: 5, isPopular: true },
    { slug: "bundesliga", name: "Bundesliga", country: "DE", priority: 6, isPopular: true },
    { slug: "serie-a", name: "Serie A", country: "IT", priority: 7, isPopular: true },
    { slug: "ligue-1", name: "Ligue 1", country: "FR", priority: 8, isPopular: true },
    { slug: "uefa-europa-league", name: "UEFA Europa League", country: "EU", priority: 9, isPopular: true },
    { slug: "uefa-conference-league", name: "UEFA Conference League", country: "EU", priority: 10, isPopular: false },
    { slug: "caf-confederation-cup", name: "CAF Confederation Cup", country: "AF", priority: 11, isPopular: true },
  ];

  const compBySlug = new Map<string, number>();
  const seasonByCompSlug = new Map<string, number>();

  for (const c of compDefs) {
    const [comp] = await db
      .insert(competitions)
      .values({
        countryId: countryByCode.get(c.country)!,
        slug: c.slug,
        name: c.name,
        sportSlug: "football",
        priority: c.priority,
        isPopular: c.isPopular,
        externalProvider: "sample",
      })
      .returning();
    compBySlug.set(c.slug, comp.id);

    const [season] = await db
      .insert(seasons)
      .values({
        competitionId: comp.id,
        name: "2026/27",
        isCurrent: true,
      })
      .returning();
    seasonByCompSlug.set(c.slug, season.id);
  }

  // 4. Teams
  const teamDefs = [
    // Tanzania NBC Premier League
    { slug: "simba-sc", name: "Simba SC", shortName: "Simba SC", code: "SIM", country: "TZ", color: "#DC2626" },
    { slug: "young-africans", name: "Young Africans SC", shortName: "Yanga SC", code: "YNG", country: "TZ", color: "#16A34A" },
    { slug: "azam-fc", name: "Azam FC", shortName: "Azam FC", code: "AZM", country: "TZ", color: "#2563EB" },
    { slug: "singida-black-stars", name: "Singida Black Stars", shortName: "Singida BS", code: "SBS", country: "TZ", color: "#CA8A04" },
    { slug: "coastal-union", name: "Coastal Union", shortName: "Coastal", code: "CUN", country: "TZ", color: "#B91C1C" },
    { slug: "namungo-fc", name: "Namungo FC", shortName: "Namungo", code: "NAM", country: "TZ", color: "#15803D" },
    // EPL
    { slug: "arsenal", name: "Arsenal", shortName: "Arsenal", code: "ARS", country: "GB", color: "#EF4444" },
    { slug: "manchester-city", name: "Manchester City", shortName: "Man City", code: "MCI", country: "GB", color: "#38BDF8" },
    { slug: "liverpool", name: "Liverpool", shortName: "Liverpool", code: "LIV", country: "GB", color: "#DC2626" },
    { slug: "chelsea", name: "Chelsea", shortName: "Chelsea", code: "CHE", country: "GB", color: "#1D4ED8" },
    // UEFA / Europe
    { slug: "real-madrid", name: "Real Madrid", shortName: "Real Madrid", code: "RMA", country: "ES", color: "#E2E8F0" },
    { slug: "fc-barcelona", name: "FC Barcelona", shortName: "Barcelona", code: "BAR", country: "ES", color: "#7C3AED" },
    { slug: "bayern-munich", name: "Bayern Munich", shortName: "Bayern", code: "BAY", country: "DE", color: "#DC2626" },
    { slug: "borussia-dortmund", name: "Borussia Dortmund", shortName: "Dortmund", code: "BVB", country: "DE", color: "#EAB308" },
    { slug: "inter-milan", name: "Inter Milan", shortName: "Inter", code: "INT", country: "IT", color: "#2563EB" },
    { slug: "ac-milan", name: "AC Milan", shortName: "AC Milan", code: "ACM", country: "IT", color: "#B91C1C" },
    { slug: "psg", name: "Paris Saint-Germain", shortName: "PSG", code: "PSG", country: "FR", color: "#1E40AF" },
    { slug: "marseille", name: "Olympique Marseille", shortName: "Marseille", code: "OM", country: "FR", color: "#0EA5E9" },
    { slug: "as-roma", name: "AS Roma", shortName: "AS Roma", code: "ROM", country: "IT", color: "#991B1B" },
    { slug: "athletic-club", name: "Athletic Club", shortName: "Athletic", code: "ATH", country: "ES", color: "#DC2626" },
    { slug: "fiorentina", name: "ACF Fiorentina", shortName: "Fiorentina", code: "FIO", country: "IT", color: "#7C3AED" },
    { slug: "real-betis", name: "Real Betis", shortName: "Real Betis", code: "BET", country: "ES", color: "#16A34A" },
    // CAF
    { slug: "al-ahly", name: "Al Ahly SC", shortName: "Al Ahly", code: "AHL", country: "AF", color: "#DC2626" },
    { slug: "mamelodi-sundowns", name: "Mamelodi Sundowns", shortName: "Sundowns", code: "SUN", country: "AF", color: "#EAB308" },
    { slug: "rs-berkane", name: "RS Berkane", shortName: "RS Berkane", code: "RSB", country: "AF", color: "#EA580C" },
    { slug: "zamalek", name: "Zamalek SC", shortName: "Zamalek", code: "ZAM", country: "AF", color: "#E2E8F0" },
  ];

  const teamBySlug = new Map<string, { id: number; shortName: string }>();
  for (const t of teamDefs) {
    const [row] = await db
      .insert(teams)
      .values({
        countryId: countryByCode.get(t.country)!,
        slug: t.slug,
        name: t.name,
        shortName: t.shortName,
        code: t.code,
        primaryColor: t.color,
        externalProvider: "sample",
      })
      .returning();
    teamBySlug.set(t.slug, { id: row.id, shortName: row.shortName });
  }

  // 5. Sample Development Fixtures (Live + Today + Upcoming)
  const now = Date.now();
  const hour = 3600 * 1000;

  const matchDefs = [
    {
      comp: "tanzania-nbc-premier-league",
      home: "simba-sc",
      away: "young-africans",
      kickoffOffsetMs: -42 * 60 * 1000,
      status: "live",
      clockMinute: 62,
      homeScore: 1,
      awayScore: 1,
      htHomeScore: 1,
      htAwayScore: 0,
      isFeatured: true,
      odds: { home: 2.35, draw: 2.85, away: 3.10 },
      stats: {
        possession: [52, 48],
        shots: [11, 9],
        shotsOnTarget: [5, 4],
        corners: [6, 4],
        yellowCards: [2, 2],
        redCards: [0, 0],
        attacks: [68, 61],
        dangerousAttacks: [39, 34],
      },
      events: [
        { minute: 24, eventType: "goal", teamSide: "home", playerName: "K. Denis", detail: "Right-footed finish from box" },
        { minute: 38, eventType: "yellow_card", teamSide: "away", playerName: "B. Mwamnyeto", detail: "Tactical foul" },
        { minute: 55, eventType: "goal", teamSide: "away", playerName: "S. Aziz Ki", detail: "Direct free-kick" },
      ],
    },
    {
      comp: "english-premier-league",
      home: "arsenal",
      away: "manchester-city",
      kickoffOffsetMs: -28 * 60 * 1000,
      status: "live",
      clockMinute: 34,
      homeScore: 1,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: true,
      odds: { home: 1.95, draw: 3.45, away: 3.85 },
      stats: {
        possession: [47, 53],
        shots: [7, 6],
        shotsOnTarget: [3, 2],
        corners: [4, 3],
        yellowCards: [1, 1],
        redCards: [0, 0],
        attacks: [44, 51],
        dangerousAttacks: [22, 25],
      },
      events: [
        { minute: 19, eventType: "goal", teamSide: "home", playerName: "B. Saka", detail: "Curled left-foot strike" },
      ],
    },
    {
      comp: "caf-champions-league",
      home: "al-ahly",
      away: "mamelodi-sundowns",
      kickoffOffsetMs: -50 * 60 * 1000,
      status: "halftime",
      clockMinute: 45,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: 0,
      htAwayScore: 0,
      isFeatured: true,
      odds: { home: 2.18, draw: 2.75, away: 3.60 },
      stats: {
        possession: [49, 51],
        shots: [6, 5],
        shotsOnTarget: [2, 1],
        corners: [3, 2],
        yellowCards: [1, 2],
        redCards: [0, 0],
      },
      events: [],
    },
    {
      comp: "tanzania-nbc-premier-league",
      home: "azam-fc",
      away: "singida-black-stars",
      kickoffOffsetMs: 2 * hour,
      status: "scheduled",
      clockMinute: null,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: true,
      odds: { home: 1.72, draw: 3.40, away: 4.90 },
      stats: null,
      events: [],
    },
    {
      comp: "tanzania-nbc-premier-league",
      home: "coastal-union",
      away: "namungo-fc",
      kickoffOffsetMs: 4 * hour,
      status: "scheduled",
      clockMinute: null,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: false,
      odds: { home: 2.25, draw: 3.05, away: 3.30 },
      stats: null,
      events: [],
    },
    {
      comp: "english-premier-league",
      home: "liverpool",
      away: "chelsea",
      kickoffOffsetMs: 3 * hour,
      status: "scheduled",
      clockMinute: null,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: true,
      odds: { home: 1.82, draw: 3.80, away: 4.15 },
      stats: null,
      events: [],
    },
    {
      comp: "uefa-champions-league",
      home: "real-madrid",
      away: "bayern-munich",
      kickoffOffsetMs: 5 * hour,
      status: "scheduled",
      clockMinute: null,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: true,
      odds: { home: 2.05, draw: 3.65, away: 3.40 },
      stats: null,
      events: [],
    },
    {
      comp: "la-liga",
      home: "fc-barcelona",
      away: "real-madrid",
      kickoffOffsetMs: 18 * hour,
      status: "scheduled",
      clockMinute: null,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: true,
      odds: { home: 2.30, draw: 3.55, away: 2.95 },
      stats: null,
      events: [],
    },
    {
      comp: "bundesliga",
      home: "bayern-munich",
      away: "borussia-dortmund",
      kickoffOffsetMs: 22 * hour,
      status: "scheduled",
      clockMinute: null,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: false,
      odds: { home: 1.62, draw: 4.30, away: 4.85 },
      stats: null,
      events: [],
    },
    {
      comp: "serie-a",
      home: "inter-milan",
      away: "ac-milan",
      kickoffOffsetMs: 26 * hour,
      status: "scheduled",
      clockMinute: null,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: false,
      odds: { home: 1.98, draw: 3.45, away: 3.80 },
      stats: null,
      events: [],
    },
    {
      comp: "ligue-1",
      home: "psg",
      away: "marseille",
      kickoffOffsetMs: 28 * hour,
      status: "scheduled",
      clockMinute: null,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: false,
      odds: { home: 1.55, draw: 4.40, away: 5.40 },
      stats: null,
      events: [],
    },
    {
      comp: "uefa-europa-league",
      home: "as-roma",
      away: "athletic-club",
      kickoffOffsetMs: 30 * hour,
      status: "scheduled",
      clockMinute: null,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: false,
      odds: { home: 2.20, draw: 3.25, away: 3.35 },
      stats: null,
      events: [],
    },
    {
      comp: "uefa-conference-league",
      home: "fiorentina",
      away: "real-betis",
      kickoffOffsetMs: 32 * hour,
      status: "scheduled",
      clockMinute: null,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: false,
      odds: { home: 2.15, draw: 3.30, away: 3.45 },
      stats: null,
      events: [],
    },
    {
      comp: "caf-confederation-cup",
      home: "rs-berkane",
      away: "zamalek",
      kickoffOffsetMs: 36 * hour,
      status: "scheduled",
      clockMinute: null,
      homeScore: 0,
      awayScore: 0,
      htHomeScore: null,
      htAwayScore: null,
      isFeatured: false,
      odds: { home: 2.10, draw: 3.10, away: 3.65 },
      stats: null,
      events: [],
    },
  ];

  for (const m of matchDefs) {
    const homeTeam = teamBySlug.get(m.home)!;
    const awayTeam = teamBySlug.get(m.away)!;
    const [matchRow] = await db
      .insert(matches)
      .values({
        competitionId: compBySlug.get(m.comp)!,
        seasonId: seasonByCompSlug.get(m.comp)!,
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        kickoffAt: new Date(now + m.kickoffOffsetMs),
        status: m.status,
        clockMinute: m.clockMinute,
        homeScore: m.homeScore,
        awayScore: m.awayScore,
        htHomeScore: m.htHomeScore,
        htAwayScore: m.htAwayScore,
        isFeatured: m.isFeatured,
        isDemoData: true,
        externalProvider: "sample",
        statsJson: m.stats,
      })
      .returning();

    if (m.events.length > 0) {
      await db.insert(matchEvents).values(
        m.events.map((ev) => ({
          matchId: matchRow.id,
          minute: ev.minute,
          eventType: ev.eventType,
          teamSide: ev.teamSide,
          playerName: ev.playerName,
          detail: ev.detail,
        }))
      );
    }

    const marketDefs = buildFootballMarkets(homeTeam.shortName, awayTeam.shortName, m.odds);
    for (const mk of marketDefs) {
      const [marketRow] = await db
        .insert(markets)
        .values({
          matchId: matchRow.id,
          marketKey: mk.marketKey,
          name: mk.name,
          category: mk.category,
          status: "open",
          displayOrder: mk.displayOrder,
        })
        .returning();

      await db.insert(selections).values(
        mk.selections.map((sel) => ({
          marketId: marketRow.id,
          outcomeKey: sel.outcomeKey,
          label: sel.label,
          line: sel.line ?? null,
          odds: sel.odds,
          status: "open",
        }))
      );
    }
  }

  // 6. Casino Providers, Categories & Games
  const providerDefs = [
    {
      code: "1wintz-demo-lab",
      name: "1WIN TZ Demo Lab",
      aggregatorName: "Internal Non-Monetary Sandbox",
      integrationStatus: "authorized_demo",
      supportsTanzania: true,
      supportsTzs: true,
      supportsDemoMode: true,
      licenseNotes: "Built-in non-monetary interactive demo games for UI & platform testing only.",
    },
    {
      code: "spribe",
      name: "Spribe",
      aggregatorName: "Authorized B2B Aggregator (e.g. SOFTSWISS / Slotegrator)",
      integrationStatus: "pending_agreement",
      supportsTanzania: true,
      supportsTzs: true,
      supportsDemoMode: true,
      licenseNotes: "Commercial B2B aggregator contract & GBT Internet Casino license required prior to live launch.",
    },
    {
      code: "pragmatic-play",
      name: "Pragmatic Play",
      aggregatorName: "Authorized B2B Aggregator / Direct API",
      integrationStatus: "pending_agreement",
      supportsTanzania: true,
      supportsTzs: true,
      supportsDemoMode: true,
      licenseNotes: "Requires signed commercial distribution agreement & GLI/GBT compliance verification.",
    },
    {
      code: "evolution",
      name: "Evolution",
      aggregatorName: "Evolution Live Casino Direct / Aggregator",
      integrationStatus: "pending_agreement",
      supportsTanzania: true,
      supportsTzs: true,
      supportsDemoMode: false,
      licenseNotes: "Live dealer tables require commercial contract, seamless wallet certification & GBT approval.",
    },
    {
      code: "bgaming",
      name: "BGaming",
      aggregatorName: "SOFTSWISS Game Aggregator",
      integrationStatus: "pending_agreement",
      supportsTanzania: true,
      supportsTzs: true,
      supportsDemoMode: true,
      licenseNotes: "Provably fair HTML5 slots & casual titles; awaits aggregator sandbox credentials.",
    },
    {
      code: "playtech",
      name: "Playtech",
      aggregatorName: "Playtech POP / IMS",
      integrationStatus: "pending_agreement",
      supportsTanzania: true,
      supportsTzs: true,
      supportsDemoMode: true,
      licenseNotes: "Enterprise studio integration; requires commercial onboarding & GBT approval.",
    },
  ];

  const insertedProviders = await db.insert(casinoProviders).values(providerDefs).returning();
  const providerByCode = new Map(insertedProviders.map((p) => [p.code, p.id]));

  const catDefs = [
    { slug: "popular", name: "Popular Games", iconName: "flame", displayOrder: 1 },
    { slug: "all", name: "All Games", iconName: "grid", displayOrder: 2 },
    { slug: "slots", name: "Slots", iconName: "sparkles", displayOrder: 3 },
    { slug: "live-casino", name: "Live Casino", iconName: "tv", displayOrder: 4 },
    { slug: "roulette", name: "Roulette", iconName: "circle-dot", displayOrder: 5 },
    { slug: "blackjack", name: "Blackjack", iconName: "spade", displayOrder: 6 },
    { slug: "baccarat", name: "Baccarat", iconName: "gem", displayOrder: 7 },
    { slug: "crash-games", name: "Crash Games", iconName: "zap", displayOrder: 8 },
    { slug: "instant-games", name: "Instant Games", iconName: "rocket", displayOrder: 9 },
    { slug: "table-games", name: "Table Games", iconName: "layers", displayOrder: 10 },
    { slug: "new-games", name: "New Games", iconName: "star", displayOrder: 11 },
    { slug: "featured", name: "Featured Games", iconName: "crown", displayOrder: 12 },
  ];

  const insertedCats = await db.insert(casinoCategories).values(catDefs).returning();
  const catBySlug = new Map(insertedCats.map((c) => [c.slug, c.id]));

  const gameDefs = [
    // Interactive non-monetary sandbox demos (1WIN TZ Demo Lab)
    {
      slug: "kilimanjaro-crash-demo",
      title: "Kilimanjaro Crash (Demo)",
      provider: "1wintz-demo-lab",
      gradient: "from-emerald-600 via-teal-800 to-slate-950",
      accent: "#00E676",
      badge: "DEMO SANDBOX",
      rtp: "97.0% (Demo)",
      volatility: "Medium-High",
      isDemoAvailable: true,
      isFeatured: true,
      isNew: true,
      isLiveDealer: false,
      playCount: 4820,
      cats: ["popular", "crash-games", "instant-games", "featured", "new-games"],
    },
    {
      slug: "serengeti-spins-demo",
      title: "Serengeti Gold Spins (Demo)",
      provider: "1wintz-demo-lab",
      gradient: "from-amber-600 via-orange-900 to-slate-950",
      accent: "#F59E0B",
      badge: "DEMO SANDBOX",
      rtp: "96.4% (Demo)",
      volatility: "High",
      isDemoAvailable: true,
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 3910,
      cats: ["popular", "slots", "featured"],
    },
    {
      slug: "dar-roulette-demo",
      title: "European Roulette (Demo)",
      provider: "1wintz-demo-lab",
      gradient: "from-rose-700 via-red-950 to-slate-950",
      accent: "#FF3B5C",
      badge: "DEMO SANDBOX",
      rtp: "97.3% (Demo)",
      volatility: "Medium",
      isDemoAvailable: true,
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 2740,
      cats: ["popular", "roulette", "table-games", "featured"],
    },
    {
      slug: "zanzibar-blackjack-demo",
      title: "Classic Blackjack 21 (Demo)",
      provider: "1wintz-demo-lab",
      gradient: "from-cyan-700 via-blue-950 to-slate-950",
      accent: "#38BDF8",
      badge: "DEMO SANDBOX",
      rtp: "99.4% (Demo)",
      volatility: "Low",
      isDemoAvailable: true,
      isFeatured: false,
      isNew: true,
      isLiveDealer: false,
      playCount: 2150,
      cats: ["blackjack", "table-games", "new-games"],
    },
    // Authorized Third-Party Provider Catalog Entries (Unavailable until Commercial Agreement)
    {
      slug: "spribe-aviator",
      title: "Aviator",
      provider: "spribe",
      gradient: "from-red-600 via-rose-900 to-slate-950",
      accent: "#EF4444",
      badge: "PARTNER CATALOG",
      rtp: "97.0%",
      volatility: "Medium",
      isDemoAvailable: false,
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 9850,
      cats: ["popular", "crash-games", "instant-games", "featured"],
    },
    {
      slug: "spribe-mines",
      title: "Mines",
      provider: "spribe",
      gradient: "from-indigo-600 via-blue-950 to-slate-950",
      accent: "#6366F1",
      badge: "PARTNER CATALOG",
      rtp: "97.0%",
      volatility: "Adjustable",
      isDemoAvailable: false,
      isFeatured: false,
      isNew: false,
      isLiveDealer: false,
      playCount: 5400,
      cats: ["instant-games", "popular"],
    },
    {
      slug: "pragmatic-gates-of-olympus",
      title: "Gates of Olympus",
      provider: "pragmatic-play",
      gradient: "from-violet-600 via-purple-950 to-slate-950",
      accent: "#A855F7",
      badge: "PARTNER CATALOG",
      rtp: "96.5%",
      volatility: "High",
      isDemoAvailable: false,
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 8420,
      cats: ["popular", "slots", "featured"],
    },
    {
      slug: "pragmatic-sweet-bonanza",
      title: "Sweet Bonanza",
      provider: "pragmatic-play",
      gradient: "from-pink-600 via-fuchsia-950 to-slate-950",
      accent: "#EC4899",
      badge: "PARTNER CATALOG",
      rtp: "96.48%",
      volatility: "High",
      isDemoAvailable: false,
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 7910,
      cats: ["popular", "slots", "featured"],
    },
    {
      slug: "pragmatic-big-bass-splash",
      title: "Big Bass Splash",
      provider: "pragmatic-play",
      gradient: "from-sky-600 via-blue-950 to-slate-950",
      accent: "#0EA5E9",
      badge: "PARTNER CATALOG",
      rtp: "96.71%",
      volatility: "High",
      isDemoAvailable: false,
      isFeatured: false,
      isNew: true,
      isLiveDealer: false,
      playCount: 4120,
      cats: ["slots", "new-games"],
    },
    {
      slug: "evolution-lightning-roulette",
      title: "Lightning Roulette",
      provider: "evolution",
      gradient: "from-amber-500 via-yellow-950 to-slate-950",
      accent: "#FACC15",
      badge: "LIVE DEALER",
      rtp: "97.3%",
      volatility: "High",
      isDemoAvailable: false,
      isFeatured: true,
      isNew: false,
      isLiveDealer: true,
      playCount: 6890,
      cats: ["popular", "live-casino", "roulette", "featured"],
    },
    {
      slug: "evolution-crazy-time",
      title: "Crazy Time",
      provider: "evolution",
      gradient: "from-fuchsia-600 via-indigo-950 to-slate-950",
      accent: "#E879F9",
      badge: "LIVE SHOW",
      rtp: "96.08%",
      volatility: "High",
      isDemoAvailable: false,
      isFeatured: true,
      isNew: false,
      isLiveDealer: true,
      playCount: 7350,
      cats: ["popular", "live-casino", "featured"],
    },
    {
      slug: "evolution-vip-blackjack",
      title: "VIP Speed Blackjack",
      provider: "evolution",
      gradient: "from-emerald-700 via-slate-900 to-slate-950",
      accent: "#10B981",
      badge: "LIVE DEALER",
      rtp: "99.28%",
      volatility: "Low",
      isDemoAvailable: false,
      isFeatured: false,
      isNew: false,
      isLiveDealer: true,
      playCount: 4230,
      cats: ["live-casino", "blackjack", "table-games"],
    },
    {
      slug: "evolution-speed-baccarat",
      title: "Speed Baccarat A",
      provider: "evolution",
      gradient: "from-teal-600 via-emerald-950 to-slate-950",
      accent: "#14B8A6",
      badge: "LIVE DEALER",
      rtp: "98.94%",
      volatility: "Low",
      isDemoAvailable: false,
      isFeatured: false,
      isNew: false,
      isLiveDealer: true,
      playCount: 3890,
      cats: ["live-casino", "baccarat", "table-games"],
    },
    {
      slug: "bgaming-elvis-frog",
      title: "Elvis Frog in Vegas",
      provider: "bgaming",
      gradient: "from-lime-600 via-emerald-950 to-slate-950",
      accent: "#84CC16",
      badge: "PARTNER CATALOG",
      rtp: "96.0%",
      volatility: "Medium-High",
      isDemoAvailable: false,
      isFeatured: false,
      isNew: false,
      isLiveDealer: false,
      playCount: 3340,
      cats: ["slots", "popular"],
    },
    {
      slug: "bgaming-plinko-xy",
      title: "Plinko XY",
      provider: "bgaming",
      gradient: "from-cyan-600 via-indigo-950 to-slate-950",
      accent: "#06B6D4",
      badge: "PARTNER CATALOG",
      rtp: "99.0%",
      volatility: "Adjustable",
      isDemoAvailable: false,
      isFeatured: false,
      isNew: true,
      isLiveDealer: false,
      playCount: 4510,
      cats: ["instant-games", "new-games"],
    },
    {
      slug: "playtech-quantum-roulette",
      title: "Quantum Roulette Live",
      provider: "playtech",
      gradient: "from-blue-600 via-indigo-950 to-slate-950",
      accent: "#3B82F6",
      badge: "LIVE DEALER",
      rtp: "97.3%",
      volatility: "Medium-High",
      isDemoAvailable: false,
      isFeatured: false,
      isNew: true,
      isLiveDealer: true,
      playCount: 2980,
      cats: ["live-casino", "roulette", "new-games"],
    },
  ];

  for (const g of gameDefs) {
    const [gameRow] = await db
      .insert(casinoGames)
      .values({
        providerId: providerByCode.get(g.provider)!,
        slug: g.slug,
        title: g.title,
        thumbnailGradient: g.gradient,
        accentColor: g.accent,
        badgeText: g.badge,
        rtp: g.rtp,
        volatility: g.volatility,
        isDemoAvailable: g.isDemoAvailable,
        isFeatured: g.isFeatured,
        isNew: g.isNew,
        isLiveDealer: g.isLiveDealer,
        playCount: g.playCount,
      })
      .returning();

    const allCats = new Set(["all", ...g.cats]);
    for (const cSlug of allCats) {
      const catId = catBySlug.get(cSlug);
      if (catId) {
        await db.insert(casinoGameCategories).values({ gameId: gameRow.id, categoryId: catId });
      }
    }
  }

  // 7. Seed Configurable Promotions (Demo Preview — Subject to Regulatory Review)
  await db.insert(promotions).values([
    {
      slug: "welcome-demo-pack",
      title: "TZS 500,000 Demo Credits Starter Pack",
      subtitle: "Explore 1WIN TZ Sportsbook Risk-Free",
      description:
        "Every newly registered 1WIN TZ account automatically receives TZS 500,000 in virtual Demo Credits to test single bets, accumulators, and live odds with zero financial risk.",
      promoType: "welcome",
      badgeLabel: "DEMO ONLY",
      accentGradient: "from-emerald-600 via-teal-800 to-slate-900",
      ctaLabel: "Claim Demo Credits",
      ctaHref: "/auth/register",
      termsSummary:
        "Virtual Demo Credits only. No cash value, non-withdrawable. Real-money welcome bonuses remain disabled pending Gaming Board of Tanzania (GBT) approval.",
      isActive: true,
      isDemoOnly: true,
      requiresRegulatoryReview: true,
      createdByUserId: adminUser.id,
    },
    {
      slug: "nbc-premier-league-acca",
      title: "NBC Premier League Accumulator Showcase",
      subtitle: "Tanzania Football Multi-Leg Testing",
      description:
        "Build 3+ leg accumulators across Tanzania NBC Premier League, CAF Champions League, and European top flights in our Demo Betting Engine.",
      promoType: "sports",
      badgeLabel: "SPORTS DEMO",
      accentGradient: "from-blue-700 via-indigo-900 to-slate-900",
      ctaLabel: "Bet NBC League",
      ctaHref: "/football?competition=tanzania-nbc-premier-league",
      termsSummary:
        "Illustrative demo showcase only. Real-money odds boosts and bonus terms require formal regulatory review prior to live launch.",
      isActive: true,
      isDemoOnly: true,
      requiresRegulatoryReview: true,
      createdByUserId: adminUser.id,
    },
    {
      slug: "casino-demo-sandbox",
      title: "Casino Demo Lobby Preview",
      subtitle: "Test Crash, Slots & Table Mechanics",
      description:
        "Try our built-in non-monetary sandbox demo titles and explore our planned licensed catalog from Evolution, Pragmatic Play, Spribe, BGaming, and Playtech.",
      promoType: "casino",
      badgeLabel: "CASINO DEMO",
      accentGradient: "from-purple-700 via-fuchsia-950 to-slate-900",
      ctaLabel: "Open Casino Lobby",
      ctaHref: "/casino",
      termsSummary:
        "Third-party studio games remain locked until commercial provider contracts and GBT Internet Casino licensing are secured.",
      isActive: true,
      isDemoOnly: true,
      requiresRegulatoryReview: true,
      createdByUserId: adminUser.id,
    },
    {
      slug: "weekend-derby-tournament",
      title: "Dar es Salaam Derby Leaderboard (Preview)",
      subtitle: "Upcoming Community Tournament Format",
      description:
        "Preview of our configurable tournament promotion card managed directly through the 1WIN TZ Admin Dashboard.",
      promoType: "tournament",
      badgeLabel: "PENDING REVIEW",
      accentGradient: "from-amber-600 via-orange-950 to-slate-900",
      ctaLabel: "View Live Fixtures",
      ctaHref: "/live",
      termsSummary:
        "Scheduled preview only. Prizes and real-money eligibility are inactive until full compliance clearance.",
      isActive: true,
      isDemoOnly: true,
      requiresRegulatoryReview: true,
      createdByUserId: adminUser.id,
    },
  ]);

  await db.insert(adminActivityLogs).values({
    adminUserId: adminUser.id,
    action: "system.seed",
    targetType: "database",
    targetId: "initial",
    summary: "Initialized 1WIN TZ PostgreSQL database with RBAC roles, sample Tanzania/global fixtures, casino catalog, and demo promotions.",
  });
}

export async function getAdminUserId(db: AppDatabase): Promise<number | null> {
  const [u] = await db.select().from(users).where(eq(users.email, "admin@1wintz.demo")).limit(1);
  return u?.id ?? null;
}

/**
 * Configures the 12 playable in-house 1WIN TZ Originals Demo games styled after
 * fast instant/crash/mines/table games and hides unapproved third-party casino
 * studio cards from the active public lobby (no third-party clutter).
 */
export async function ensureDemoPolishSeed(db: AppDatabase): Promise<void> {
  const [demoProv] = await db
    .select()
    .from(casinoProviders)
    .where(eq(casinoProviders.code, "1wintz-demo-lab"))
    .limit(1);
  if (!demoProv) return;

  // Rename internal demo provider cleanly to "1WIN TZ Games"
  await db
    .update(casinoProviders)
    .set({
      name: "1WIN TZ Games",
      aggregatorName: "In-House Demo Originals (Non-Monetary)",
      integrationStatus: "authorized_demo",
      isActive: true,
    })
    .where(eq(casinoProviders.id, demoProv.id));

  // Hide unapproved external third-party casino studios from the active public lobby
  // while keeping their provider records intact for Admin compliance tracking.
  const allProvs = await db.select().from(casinoProviders);
  for (const p of allProvs) {
    if (p.id !== demoProv.id) {
      await db
        .update(casinoProviders)
        .set({ isActive: false })
        .where(eq(casinoProviders.id, p.id));
    }
  }

  // Keep all 21 1WIN Games with official portrait cover artwork active
  const existingGames = await db.select().from(casinoGames);
  const keepSlugs = new Set([
    "1wintz-mines",
    "1wintz-crypto-mines",
    "1wintz-mines-classic",
    "1wintz-jet-xpress",
    "1wintz-crash",
    "1wintz-rocket-boost",
    "1wintz-speed-n-cash",
    "1wintz-rocket-x",
    "1wintz-plinko",
    "1wintz-tower",
    "1wintz-dice",
    "1wintz-coinflip",
    "1wintz-limbo",
    "1wintz-penalty",
    "1wintz-lucky-road",
    "1wintz-crypto-merge",
    "1wintz-instant-double",
    "1wintz-cash-girls",
    "1wintz-poker",
    "1wintz-blackjack",
    "1wintz-hilo",
    "1wintz-keno",
  ]);

  for (const g of existingGames) {
    if (!keepSlugs.has(g.slug)) {
      await db
        .update(casinoGames)
        .set({ isActive: false })
        .where(eq(casinoGames.id, g.id));
    }
  }

  const cats = await db.select().from(casinoCategories);
  const catBySlug = new Map(cats.map((c) => [c.slug, c.id]));

  const originalsGames = [
    {
      slug: "1wintz-mines",
      title: "Mines",
      gradient: "from-[#1A5FB4] via-[#2B7DE0] to-[#7FB3F5]",
      accent: "#38BDF8",
      badge: "1WIN GAMES",
      rtp: "97.0%",
      volatility: "Adjustable",
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 73,
      cats: ["popular", "instant-games", "featured"],
    },
    {
      slug: "1wintz-crypto-mines",
      title: "Crypto Mines",
      gradient: "from-[#0E5934] via-[#1B7A4B] to-[#68C490]",
      accent: "#1ED760",
      badge: "1WIN GAMES",
      rtp: "97.2%",
      volatility: "Adjustable",
      isFeatured: true,
      isNew: true,
      isLiveDealer: false,
      playCount: 34,
      cats: ["popular", "instant-games", "featured", "new-games"],
    },
    {
      slug: "1wintz-mines-classic",
      title: "Mines Classic",
      gradient: "from-[#1D6B68] via-[#2F938D] to-[#91D5CF]",
      accent: "#38BDF8",
      badge: "1WIN GAMES",
      rtp: "97.0%",
      volatility: "Medium",
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 65,
      cats: ["popular", "instant-games", "featured"],
    },
    {
      slug: "1wintz-jet-xpress",
      title: "Lucky Jet",
      gradient: "from-[#5A21A8] via-[#7B35D4] to-[#B77BF7]",
      accent: "#FACC15",
      badge: "1WIN GAMES",
      rtp: "97.0%",
      volatility: "High",
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 2486,
      cats: ["popular", "crash-games", "instant-games", "featured"],
    },
    {
      slug: "1wintz-crash",
      title: "Crash",
      gradient: "from-[#0E59C5] via-[#2684F2] to-[#72B6FC]",
      accent: "#FFFFFF",
      badge: "1WIN GAMES",
      rtp: "97.2%",
      volatility: "Medium-High",
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 1420,
      cats: ["popular", "crash-games", "instant-games", "featured"],
    },
    {
      slug: "1wintz-rocket-boost",
      title: "Rocket Queen",
      gradient: "from-[#9D24B5] via-[#C34CE0] to-[#E998F7]",
      accent: "#F472B6",
      badge: "1WIN GAMES",
      rtp: "97.0%",
      volatility: "High",
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 940,
      cats: ["popular", "crash-games", "instant-games", "featured"],
    },
    {
      slug: "1wintz-speed-n-cash",
      title: "Speed N Cash",
      gradient: "from-[#432693] via-[#603CC0] to-[#987CE6]",
      accent: "#A78BFA",
      badge: "1WIN GAMES",
      rtp: "97.0%",
      volatility: "High",
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 815,
      cats: ["popular", "crash-games", "instant-games", "featured"],
    },
    {
      slug: "1wintz-rocket-x",
      title: "Rocket X",
      gradient: "from-[#4E2394] via-[#743CC8] to-[#B083F2]",
      accent: "#F59E0B",
      badge: "1WIN GAMES",
      rtp: "97.0%",
      volatility: "High",
      isFeatured: true,
      isNew: true,
      isLiveDealer: false,
      playCount: 742,
      cats: ["popular", "crash-games", "instant-games", "new-games"],
    },
    {
      slug: "1wintz-plinko",
      title: "Plinko",
      gradient: "from-[#0E4B8A] via-[#1B74C4] to-[#5BB4F2]",
      accent: "#0075FF",
      badge: "1WIN GAMES",
      rtp: "98.0%",
      volatility: "Medium",
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 612,
      cats: ["popular", "instant-games", "slots"],
    },
    {
      slug: "1wintz-tower",
      title: "Towers",
      gradient: "from-[#352C7A] via-[#5146A8] to-[#8C82DC]",
      accent: "#1ED760",
      badge: "1WIN GAMES",
      rtp: "97.5%",
      volatility: "High",
      isFeatured: true,
      isNew: false,
      isLiveDealer: false,
      playCount: 489,
      cats: ["popular", "instant-games", "slots"],
    },
    {
      slug: "1wintz-dice",
      title: "Dice",
      gradient: "from-[#1A357A] via-[#2C55B8] to-[#6E95F0]",
      accent: "#0075FF",
      badge: "1WIN GAMES",
      rtp: "98.5%",
      volatility: "Low-Medium",
      isFeatured: false,
      isNew: false,
      isLiveDealer: false,
      playCount: 418,
      cats: ["instant-games", "popular"],
    },
    {
      slug: "1wintz-coinflip",
      title: "Coinflip",
      gradient: "from-[#9A5B0C] via-[#CF8215] to-[#F4BE49]",
      accent: "#FACC15",
      badge: "1WIN GAMES",
      rtp: "98.0%",
      volatility: "Low",
      isFeatured: false,
      isNew: false,
      isLiveDealer: false,
      playCount: 315,
      cats: ["instant-games"],
    },
    {
      slug: "1wintz-limbo",
      title: "Limbo",
      gradient: "from-[#7A3A0D] via-[#B45C1A] to-[#E89B54]",
      accent: "#F59E0B",
      badge: "1WIN GAMES",
      rtp: "97.5%",
      volatility: "High",
      isFeatured: false,
      isNew: true,
      isLiveDealer: false,
      playCount: 364,
      cats: ["instant-games", "crash-games", "new-games"],
    },
    {
      slug: "1wintz-penalty",
      title: "Penalty",
      gradient: "from-[#0E3F8A] via-[#1C64CE] to-[#66A4FA]",
      accent: "#38BDF8",
      badge: "1WIN GAMES",
      rtp: "96.8%",
      volatility: "Medium",
      isFeatured: false,
      isNew: true,
      isLiveDealer: false,
      playCount: 298,
      cats: ["instant-games", "new-games"],
    },
    {
      slug: "1wintz-lucky-road",
      title: "Lucky Road",
      gradient: "from-[#0B5C57] via-[#138C84] to-[#5BD2C9]",
      accent: "#2DD4BF",
      badge: "1WIN GAMES",
      rtp: "97.2%",
      volatility: "Medium",
      isFeatured: false,
      isNew: true,
      isLiveDealer: false,
      playCount: 274,
      cats: ["instant-games", "new-games", "slots"],
    },
    {
      slug: "1wintz-crypto-merge",
      title: "Crypto Merge",
      gradient: "from-[#1A3552] via-[#2C567E] to-[#6A99C4]",
      accent: "#FACC15",
      badge: "1WIN GAMES",
      rtp: "97.4%",
      volatility: "Medium",
      isFeatured: false,
      isNew: true,
      isLiveDealer: false,
      playCount: 245,
      cats: ["instant-games", "new-games", "slots"],
    },
    {
      slug: "1wintz-instant-double",
      title: "Instant Double",
      gradient: "from-[#16428C] via-[#2B68C9] to-[#74A7F2]",
      accent: "#EF4444",
      badge: "1WIN GAMES",
      rtp: "97.8%",
      volatility: "Medium",
      isFeatured: false,
      isNew: true,
      isLiveDealer: false,
      playCount: 229,
      cats: ["instant-games", "new-games"],
    },
    {
      slug: "1wintz-cash-girls",
      title: "Cash Girls",
      gradient: "from-[#354F6B] via-[#537496] to-[#98B4D0]",
      accent: "#38BDF8",
      badge: "1WIN GAMES",
      rtp: "96.5%",
      volatility: "Medium-High",
      isFeatured: false,
      isNew: true,
      isLiveDealer: false,
      playCount: 310,
      cats: ["slots", "popular", "new-games"],
    },
    {
      slug: "1wintz-poker",
      title: "Poker",
      gradient: "from-[#124E2B] via-[#1E7A44] to-[#63BD85]",
      accent: "#22C55E",
      badge: "1WIN GAMES",
      rtp: "98.5%",
      volatility: "Medium",
      isFeatured: false,
      isNew: false,
      isLiveDealer: true,
      playCount: 412,
      cats: ["live-casino", "table-games", "popular"],
    },
    {
      slug: "1wintz-blackjack",
      title: "Blackjack",
      gradient: "from-[#0E3F5C] via-[#166088] to-[#4A9AC4]",
      accent: "#0075FF",
      badge: "1WIN GAMES",
      rtp: "99.4%",
      volatility: "Low",
      isFeatured: false,
      isNew: false,
      isLiveDealer: true,
      playCount: 374,
      cats: ["live-casino", "blackjack", "table-games"],
    },
    {
      slug: "1wintz-hilo",
      title: "HiLo",
      gradient: "from-[#6E1717] via-[#A32424] to-[#DD6B6B]",
      accent: "#FF3B6B",
      badge: "1WIN GAMES",
      rtp: "97.6%",
      volatility: "Low-Medium",
      isFeatured: false,
      isNew: false,
      isLiveDealer: true,
      playCount: 263,
      cats: ["live-casino", "table-games", "instant-games"],
    },
    {
      slug: "1wintz-keno",
      title: "Keno",
      gradient: "from-[#F5A800] via-[#E58E00] to-[#C87200]",
      accent: "#FACC15",
      badge: "1WIN GAMES",
      rtp: "97.0%",
      volatility: "Adjustable",
      isFeatured: true,
      isNew: true,
      isLiveDealer: false,
      playCount: 385,
      cats: ["popular", "instant-games", "new-games"],
    },
  ];

  for (const g of originalsGames) {
    const existing = await db
      .select({ id: casinoGames.id })
      .from(casinoGames)
      .where(eq(casinoGames.slug, g.slug))
      .limit(1);

    let gameId: number;
    if (existing.length > 0) {
      gameId = existing[0].id;
      await db
        .update(casinoGames)
        .set({
          title: g.title,
          thumbnailGradient: g.gradient,
          accentColor: g.accent,
          badgeText: g.badge,
          isDemoAvailable: true,
          isActive: true,
          isFeatured: g.isFeatured,
          isNew: g.isNew,
          isLiveDealer: g.isLiveDealer,
        })
        .where(eq(casinoGames.id, gameId));
    } else {
      const [created] = await db
        .insert(casinoGames)
        .values({
          providerId: demoProv.id,
          slug: g.slug,
          title: g.title,
          thumbnailGradient: g.gradient,
          accentColor: g.accent,
          badgeText: g.badge,
          rtp: g.rtp,
          volatility: g.volatility,
          isDemoAvailable: true,
          isFeatured: g.isFeatured,
          isNew: g.isNew,
          isLiveDealer: g.isLiveDealer,
          isActive: true,
          playCount: g.playCount,
        })
        .returning();
      gameId = created.id;
    }

    const allCats = new Set(["all", ...g.cats]);
    for (const cSlug of allCats) {
      const catId = catBySlug.get(cSlug);
      if (catId) {
        await db
          .insert(casinoGameCategories)
          .values({ gameId, categoryId: catId })
          .onConflictDoNothing();
      }
    }
  }

  // Ensure Real Madrid vs Bayern Munich (UCL) is live for rich multi-league live coverage
  const allMatchesCheck = await db.select().from(matches);
  const liveCount = allMatchesCheck.filter(
    (m) => m.status === "live" || m.status === "halftime"
  ).length;
  if (liveCount < 4) {
    const uclComp = await db
      .select()
      .from(competitions)
      .where(eq(competitions.slug, "uefa-champions-league"))
      .limit(1);
    if (uclComp[0]) {
      const uclMatch = allMatchesCheck.find(
        (m) => m.competitionId === uclComp[0].id && m.status === "scheduled"
      );
      if (uclMatch) {
        await db
          .update(matches)
          .set({
            status: "live",
            clockMinute: 71,
            homeScore: 2,
            awayScore: 1,
            htHomeScore: 1,
            htAwayScore: 1,
            isFeatured: true,
            statsJson: {
              possession: [54, 46],
              shots: [14, 11],
              shotsOnTarget: [6, 4],
              corners: [7, 5],
              yellowCards: [2, 3],
              redCards: [0, 0],
              attacks: [79, 64],
              dangerousAttacks: [48, 37],
            },
          })
          .where(eq(matches.id, uclMatch.id));

        await db.insert(matchEvents).values([
          {
            matchId: uclMatch.id,
            minute: 18,
            eventType: "goal",
            teamSide: "home",
            playerName: "Vinicius Jr.",
            detail: "Low drive inside far post",
          },
          {
            matchId: uclMatch.id,
            minute: 39,
            eventType: "goal",
            teamSide: "away",
            playerName: "H. Kane",
            detail: "Clinical header from cross",
          },
          {
            matchId: uclMatch.id,
            minute: 66,
            eventType: "goal",
            teamSide: "home",
            playerName: "J. Bellingham",
            detail: "Late run into six-yard box",
          },
        ]);
      }
    }
  }
}
