# Connecting `1whf.cc` — 24/7 Production Deployment Guide

Your codebase is pre-configured for **`https://1whf.cc`** with automatic PostgreSQL migrations, reverse-proxy cookie/origin handling, `/api/health` checks, and Snippe deposit + payout webhooks at **`https://1whf.cc/api/webhooks/snippe`**.

`1whf.cc` is currently registered at **Namecheap** (`dns1.registrar-servers.com` / `dns2.registrar-servers.com`). Pick whichever 24/7 host below you prefer — all three are pre-wired in this repo.

---

## Option A — Railway (Fastest 24/7 Cloud Deploy · ~5 Minutes)

1. **Push this project to a private GitHub repository** (`.env.local` is ignored automatically by `.gitignore`):
   ```bash
   git init
   git add .
   git commit -m "Production release for 1whf.cc"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. **Create a Railway Project** at https://railway.com:
   - Click **New Project → Deploy from GitHub repo** and select your repo (`railway.json` + `Dockerfile` are detected automatically).
   - Click **+ New → Database → Add PostgreSQL**.
3. **Set Variables on the Web Service** in Railway (**Variables** tab):
   ```env
   NEXT_PUBLIC_APP_NAME=1WIN
   NEXT_PUBLIC_APP_URL=https://1whf.cc
   PLATFORM_MODE=live
   REAL_MONEY_ENABLED=true
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   SESSION_SECRET=<generate-a-64-char-random-hex-secret>
   SESSION_TTL_HOURS=168
   SPORTS_DATA_PROVIDER=api-football
   API_FOOTBALL_KEY=<your-api-football-key>
   API_FOOTBALL_BASE_URL=https://v3.football.api-sports.io
   SNIPPE_BASE_URL=https://api.snippe.sh
   SNIPPE_API_KEY=<your-snippe-api-key>
   SNIPPE_WEBHOOK_SECRET=<your-snippe-whsec-secret>
   SNIPPE_WEBHOOK_URL=https://1whf.cc/api/webhooks/snippe
   ```
4. **Attach `1whf.cc` in Railway:**
   - Go to **Web Service → Settings → Networking → Custom Domain** → add **`1whf.cc`** (and optionally `www.1whf.cc`).
   - Railway will show you the exact `CNAME` / `ALIAS` target (e.g. `xxxx.up.railway.app`).
5. **Update Namecheap DNS for `1whf.cc`:**
   - Log in to **Namecheap → Domain List → `1whf.cc` → Manage → Advanced DNS**.
   - Remove the existing `Parking Page` / `URL Redirect` records.
   - Add:
     - **ALIAS Record** · Host: `@` · Value: `<railway-target>` (e.g. `xxxx.up.railway.app`) · TTL: Automatic
     - **CNAME Record** · Host: `www` · Value: `<railway-target>` · TTL: Automatic
   - Wait 2–5 minutes for automatic Let's Encrypt HTTPS to activate on `https://1whf.cc`.

---

## Option B — Render Blueprint (One-Click `render.yaml`)

1. Push the repo to GitHub (same as Option A Step 1).
2. In https://dashboard.render.com, click **New → Blueprint**, connect your GitHub repo — `render.yaml` automatically provisions both **PostgreSQL** and the **Docker Web Service**.
3. Fill in the 3 prompted secret values (`API_FOOTBALL_KEY`, `SNIPPE_API_KEY`, `SNIPPE_WEBHOOK_SECRET`).
4. In Render **Web Service → Settings → Custom Domains**, add **`1whf.cc`** and **`www.1whf.cc`**, then copy the `A` record (`@`) and `CNAME` record (`www`) into **Namecheap → Advanced DNS**.

---

## Option C — Any Ubuntu VPS (Docker Compose + Automatic Free SSL via Caddy)

1. Point **Namecheap → Advanced DNS** for `1whf.cc` to your VPS public IPv4 address:
   - **A Record** · Host: `@` · Value: `<YOUR_VPS_IPV4>` · TTL: Automatic
   - **A Record** · Host: `www` · Value: `<YOUR_VPS_IPV4>` · TTL: Automatic
2. SSH into your VPS (ports `80` and `443` open), install Docker + Docker Compose, clone your repo, and create `.env.production`:
   ```env
   POSTGRES_PASSWORD=<strong-db-password>
   NEXT_PUBLIC_APP_NAME=1WIN
   NEXT_PUBLIC_APP_URL=https://1whf.cc
   PLATFORM_MODE=live
   REAL_MONEY_ENABLED=true
   SESSION_SECRET=<generate-a-64-char-random-hex-secret>
   SESSION_TTL_HOURS=168
   SPORTS_DATA_PROVIDER=api-football
   API_FOOTBALL_KEY=<your-api-football-key>
   API_FOOTBALL_BASE_URL=https://v3.football.api-sports.io
   SNIPPE_BASE_URL=https://api.snippe.sh
   SNIPPE_API_KEY=<your-snippe-api-key>
   SNIPPE_WEBHOOK_SECRET=<your-snippe-whsec-secret>
   SNIPPE_WEBHOOK_URL=https://1whf.cc/api/webhooks/snippe
   ```
3. Launch the full 24/7 stack (PostgreSQL 16 + Next.js + Caddy automatic HTTPS for `1whf.cc`):
   ```bash
   docker compose up -d --build
   ```

---

## Final Step (After `https://1whf.cc` Is Live)

1. Open **`https://1whf.cc/api/health`** and confirm `{"ok":true,"status":"healthy"}`.
2. Open **`https://1whf.cc/api/webhooks/snippe`** and confirm `{"ok":true,"liveReady":true,"webhookUrl":"https://1whf.cc/api/webhooks/snippe"}`.
3. In your **Snippe Dashboard → Settings → Webhooks**, set the permanent Webhook URL to:
   ```
   https://1whf.cc/api/webhooks/snippe
   ```
   *(All deposits & withdrawals created on `https://1whf.cc` also pass this URL automatically in every API request.)*
