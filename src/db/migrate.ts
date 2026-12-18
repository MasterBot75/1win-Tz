import { runSqlMigrations } from "./index";

async function main() {
  console.log("[1WIN TZ] Running PostgreSQL schema migrations...");
  await runSqlMigrations();
  console.log("[1WIN TZ] PostgreSQL migrations applied successfully.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[1WIN TZ] Migration failed:", err);
  process.exit(1);
});
