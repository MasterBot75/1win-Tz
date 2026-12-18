import { ensureDatabaseReady } from "./index";

async function main() {
  console.log("[1WIN TZ] Running migrations and seeding PostgreSQL database...");
  await ensureDatabaseReady();
  console.log("[1WIN TZ] Database ready.");
  console.log("  Demo Admin : admin@1wintz.demo / Admin1WinTZ!2026");
  console.log("  Demo Player: player@1wintz.demo / Player1WinTZ!2026");
  process.exit(0);
}

main().catch((err) => {
  console.error("[1WIN TZ] Seed failed:", err);
  process.exit(1);
});
