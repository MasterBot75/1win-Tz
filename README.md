# 1WIN TZ — YOUR GAME. YOUR WIN.

**Premium Tanzania-First Sportsbook & Online Casino Platform (Demo Mode)**

> **IMPORTANT REGULATORY & DEMO NOTICE:**
> 1WIN TZ operates strictly in **DEMO MODE ONLY (`DEMO CREDITS — NO REAL MONEY`)**. Virtual `TZS` credits carry zero monetary value. Real-money wagering, mobile-money deposits/withdrawals, and live third-party casino wagers remain disabled until Gaming Board of Tanzania (GBT) licences, commercial game provider agreements, and gambling-permitted payment provider contracts are obtained.

---

## Core Highlights

- **Original 1WIN TZ Brand Identity:** Custom SVG logo kit (`public/brand/`), deep navy dark-mode UI (`#090F1E` / `#0E1629`), electric green `#00E676` accent, crisp white typography, live crimson indicators (`#FF3B5C`), and zero horizontal overflow on mobile.
- **High-Density 3-Column Desktop & Native-Feel Mobile UX:** Persistent top switcher, collapsible left sports/competitions/casino sidebar, dense center match & casino grid, sticky right Bet Slip (`Single` & `Accumulator`), fixed 5-tab mobile bottom dock, and floating expandable mobile bet slip sheet.
- **Tanzania Market Configuration:** Default `TZS` currency formatting, `Africa/Dar_es_Salaam` (EAT / UTC+3) timestamps, live **English / Swahili (`EN`/`SW`)** language toggle, and **Tanzania NBC Premier League** spotlight alongside EPL, UCL, UEL, UECL, La Liga, Bundesliga, Serie A, Ligue 1, CAF Champions League, and CAF Confederation Cup.
- **30-Table PostgreSQL Relational Database (Drizzle ORM):** Strict SQL-standard Postgres schema (`bigint` identity PKs, `numeric` money/odds, `timestamptz`, indexed foreign keys, `CHECK (balance >= 0)`, unique idempotency keys). Runs out-of-the-box with embedded real PostgreSQL (**PGlite**) locally or connects directly to any hosted **PostgreSQL / Supabase** instance via `DATABASE_URL`.
- **Server-Side Demo Betting, Immutable Wallet Ledger & Idempotent Settlement:** `SELECT ... FOR UPDATE` row locking prevents race conditions and negative balances; idempotent settlement supports single & accumulator payouts, void legs, postponed/cancelled/abandoned matches, and audit trails.
- **Real-Time SSE Live Betting Feed:** Streams live match clock, scores, odds fluctuations (with green/red flash animations), and bet-slip odds-change alerts without page reloads.
- **Authorized Casino Architecture:** 12 casino categories, search, favorites, built-in non-monetary sandbox demos, and an official B2B provider-aggregator integration layer ready for **Evolution, Pragmatic Play, Playtech, BGaming & Spribe**.
- **RBAC Admin Dashboard (`/admin`):** 5 admin roles (`super_admin`, `administrator`, `support_agent`, `sports_analyst`, `casino_manager`), KPI overview, user management, live market suspension & verified match settlement console, bet inspector, casino manager, promotions manager, and immutable admin activity logs.

---

## Quick Start (Local Development)

### Prerequisites
- Node.js `>= 20` (tested on Node `26.x`)
- Optional: PostgreSQL 15+ or Supabase project (if `DATABASE_URL` is omitted or set to `pglite://.data/pgdata`, 1WIN TZ runs automatically on real local PostgreSQL via PGlite).

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env.local
```
Never expose secret API keys (`API_FOOTBALL_KEY`, `SESSION_SECRET`, `DATABASE_URL`) in `NEXT_PUBLIC_*` variables.

### 3. Run Database Migrations & Seed
```bash
npm run db:seed
```

### 4. Start the Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### Seeded Development Accounts
| Role | Email | Password | Initial Demo Balance |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `admin@1wintz.demo` | `Admin1WinTZ!2026` | `TZS 1,000,000` (Demo) |
| **Demo Player** | `player@1wintz.demo` | `Player1WinTZ!2026` | `TZS 500,000` (Demo) |

---

## Useful Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Compile production bundle |
| `npm run typecheck` | Run TypeScript strict type checking (`tsc --noEmit`) |
| `npm run test` | Execute Vitest automated integration tests (real PostgreSQL) |
| `npm run db:migrate` | Apply PostgreSQL SQL schema migrations |
| `npm run db:seed` | Migrate & seed RBAC roles, sample fixtures, casino catalog & promos |

---

## Additional Documentation

- [Providers, Casino Agreements & Tanzania GBT Licensing](./docs/PROVIDERS_AND_LICENSING.md)
- [Cloud Deployment & Operations Guide](./docs/DEPLOYMENT.md)
- [Testing & Verification Guide](./docs/TESTING.md)
