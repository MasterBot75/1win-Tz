# 1WIN TZ — Data Providers, Casino Agreements & Tanzanian Regulatory Readiness

This document tracks all external dependencies, commercial provider evaluations, and regulatory prerequisites required before transitioning **1WIN TZ** from **Demo Mode** to licensed real-money operations in Mainland Tanzania.

---

## 1. Football Data & Odds Provider Evaluation

1WIN TZ uses a provider-independent adapter layer in `src/lib/providers/sports/index.ts`. Until a commercial API key is supplied in server-side `.env.local`, the platform operates on clearly flagged **Development Sample Data (`isDemoData = true`)**.

| Provider | Tanzania NBC Premier League | Pre-Match & Live Odds | Pricing & Rate Limits (Indicative) | Commercial Licensing Notes |
| :--- | :--- | :--- | :--- | :--- |
| **API-Football (API-Sports v3)** *(Recommended Primary)* | **Yes** (1,200+ competitions including Ligi Kuu Bara) | **Included natively** in standard plans | Free: \$0 (100 req/day)<br>Pro: \$16/mo (7,500 req/day)<br>Ultra: \$26/mo (75,000 req/day)<br>Mega: \$36/mo (150,000 req/day) | Confirm live commercial sportsbook redistribution terms before real-money launch. |
| **Sportmonks Football v3** | **Yes** (2,200+ global leagues) | **Paid Add-on** (TXODDS / major European bookmakers; lighter niche live depth) | Base €20–€30+/mo + Odds add-on; tiered hourly endpoint limits | Enterprise/Bookmaker agreement required for commercial betting platforms. |
| **The Odds API v4** | **Limited** (primarily US/EU/UK/AU mainstream leagues) | Multi-bookmaker odds credits | Free (500 credits/mo), \$30/mo (20k), \$59/mo (100k), \$249+/mo | Useful as a secondary European odds comparison feed; unsuitable as sole Tanzania feed. |

### Activating API-Football
Set in server-side `.env.local` (never `NEXT_PUBLIC_*`):
```env
SPORTS_DATA_PROVIDER="api-football"
API_FOOTBALL_KEY="your-server-side-key"
```

---

## 2. Authorized Casino Game Providers & Aggregators

1WIN TZ **never** scrapes, copies, or hosts proprietary game code from third-party operators. All studio games are integrated through an official B2B Casino Aggregator adapter (`src/lib/providers/casino/index.ts`).

| Studio | Core Content | Typical Integration Path | Tanzania / TZS Readiness | Current 1WIN TZ Status |
| :--- | :--- | :--- | :--- | :--- |
| **Evolution** | Live Roulette, Blackjack, Baccarat, Game Shows (*Crazy Time*, *Lightning Roulette*) | Direct or B2B Aggregator (SOFTSWISS, Slotegrator, EveryMatrix) | Supports TZS via aggregator; requires low-latency live stream | `pending_agreement` (locked in UI) |
| **Pragmatic Play** | High-volatility slots (*Gates of Olympus*, *Sweet Bonanza*) & Live Casino | Direct API or B2B Aggregator | Supports TZS & HTML5 mobile demo mode | `pending_agreement` (locked in UI) |
| **Spribe** | Crash & Instant Games (*Aviator*, *Mines*) — massive East African popularity | B2B Aggregator | Supports TZS, lightweight mobile HTML5 & demo mode | `pending_agreement` (locked in UI) |
| **BGaming** | Provably fair HTML5 slots & casual titles (*Plinko XY*, *Elvis Frog*) | SOFTSWISS Game Aggregator | Supports TZS & sandbox demo mode | `pending_agreement` (locked in UI) |
| **Playtech** | Enterprise Live Dealer & Slots (*Quantum Roulette*) | Playtech POP / IMS | Enterprise onboarding required | `pending_agreement` (locked in UI) |
| **1WIN TZ Demo Lab** | Non-monetary interactive sandbox demos (Crash, Slots, Roulette, Blackjack) | Built-in local sandbox | Strictly non-monetary UI demonstration | `authorized_demo` |

### Required Onboarding Steps Before Enabling Studio Games
1. Execute a commercial agreement with an authorized B2B Aggregator holding distribution rights for Tanzania.
2. Verify game lab certifications (GLI / BMM Testlabs) recognized by the Gaming Board of Tanzania.
3. Obtain sandbox API credentials, IP whitelisting, and pass seamless-wallet callback certification (`getBalance`, `debit`, `credit`, `rollback`).
4. Update the provider status in Admin Dashboard (`/admin` → Casino) only after written go-live sign-off.

---

## 3. Gaming Board of Tanzania (GBT) Licensing Checklist

Operating real-money online sports betting or online casino services in Mainland Tanzania is regulated by the **Gaming Board of Tanzania (GBT)** under the **Gaming Act, Cap. 41**:

- [ ] **Local Incorporation (BRELA):** Incorporate a Tanzanian company meeting local shareholding requirements.
- [ ] **Vertical Licences:** Obtain separate **Internet Sports Betting Licence** and (if offering real-money casino) **Internet Casino Licence**.
- [ ] **Vetting & Probity:** Police clearances, source-of-funds checks, and director/shareholder vetting (5%+ ownership).
- [ ] **Physical Office & Local Management:** Maintain a registered Mainland Tanzania office with resident management.
- [ ] **Gaming Management System (GMS) Integration:** Connect transaction/bet reporting feeds to the GBT central monitoring system.
- [ ] **Tax Compliance:** Configure Gross Gaming Revenue (GGR) tax, player winnings withholding tax, and corporate filings with TRA.
- [ ] **KYC / AML & 18+ Verification:** Activate NIDA / Passport identity verification, age gating, PEP/sanctions screening, and suspicious transaction reporting (FIU Tanzania).
- [ ] **Responsible Gambling:** Enforce deposit limits, loss limits, reality checks, and self-exclusion across all channels.

---

## 4. Future Tanzanian Payment Architecture (Disabled in Demo Mode)

The modular payment interface (`src/lib/payments/tanzania-stub.ts`) prepares integration points for:
- **Vodacom M-Pesa Tanzania**
- **Airtel Money Tanzania**
- **Tigo Pesa (Mixx by Yas)**
- **HaloPesa**
- **Licensed Tanzanian Commercial Bank Transfers**

> **Warning:** A payment aggregator operating in Tanzania is **not** automatically permitted to process gambling funds. Real-money payment endpoints remain hard-locked (`403 RegulatoryPaymentLockError`) until both GBT licensing and explicit gambling merchant agreements with each MNO/PSP and a licensed Tanzanian commercial bank are verified.
