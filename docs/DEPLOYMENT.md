# 1WIN TZ — Deployment & Operations Guide

## 1. Recommended Production Hosting Stack

| Component | Recommended Option | Notes |
| :--- | :--- | :--- |
| **Web & API Runtime** | **Vercel**, **Railway**, or **AWS ECS / Fly.io** | Next.js App Router full-stack deployment; choose an EU/Africa-adjacent region (e.g., Frankfurt `fra1` or Johannesburg `jnb`) for lowest latency to Dar es Salaam. |
| **PostgreSQL Database** | **Supabase PostgreSQL**, **AWS RDS**, or **Neon** | Standard PostgreSQL 15+ with connection pooling (PgBouncer / Supavisor). |
| **Secrets Management** | Hosting provider encrypted env vars / AWS Secrets Manager | Never commit `.env.local` or secret API keys to GitHub. |
| **Backups** | Automated daily PostgreSQL snapshots + Point-in-Time Recovery (PITR) | Retain financial/demo ledger & audit logs per regulatory retention rules. |

---

## 2. Production Environment Variables

Configure all values from `.env.example`:
- Set `DATABASE_URL` to your managed PostgreSQL connection string (`postgresql://user:pass@host:5432/dbname?sslmode=require`).
- Generate a cryptographically strong 64+ character `SESSION_SECRET`:
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```
- Keep `PLATFORM_MODE="demo"` and `REAL_MONEY_ENABLED="false"` until all items in `docs/PROVIDERS_AND_LICENSING.md` are legally cleared.
- Add server-side `API_FOOTBALL_KEY` when activating live sports data.

---

## 3. Database Migration & Deployment Steps

```bash
# 1. Install dependencies
npm ci

# 2. Apply PostgreSQL schema migrations
npm run db:migrate

# 3. (Optional for staging/demo) Seed initial RBAC roles & sample catalog
npm run db:seed

# 4. Run full verification suite
npm run typecheck
npm run test

# 5. Build & start production server
npm run build
npm run start
```

---

## 4. Security Hardening Checklist

- `HttpOnly`, `SameSite=Lax`, `Secure` (in production) signed session cookies backed by revocable PostgreSQL `sessions` rows.
- `crypto.scrypt` per-user salted password hashing with `crypto.timingSafeEqual`.
- Same-origin CSRF verification on state-changing API routes.
- Per-IP and per-user rate limiting on registration, login, password reset, demo top-up, and bet placement.
- Security response headers configured in `next.config.ts` (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
- Strict RBAC middleware (`requireAdmin`) logging every administrative mutation to `admin_activity_logs`.
- Parameterized queries via Drizzle ORM (SQL injection protection) and Zod schema validation on every API route.
