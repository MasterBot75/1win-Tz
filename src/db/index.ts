import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";

export type AppDatabase =
  | NodePgDatabase<typeof schema>
  | PgliteDatabase<typeof schema>;

interface DbState {
  db: AppDatabase;
  driver: "pg" | "pglite";
  rawExec: (sql: string) => Promise<void>;
  pool?: Pool;
  pglite?: PGlite;
  bootstrapped?: boolean;
  bootstrapPromise?: Promise<void>;
}

const globalForDb = globalThis as unknown as {
  __oneWinTzDb?: DbState;
};

function resolveLocalPgliteDir(dbUrl?: string): string | undefined {
  if (dbUrl === "memory://" || process.env.NODE_ENV === "test") {
    return undefined;
  }

  let candidate: string;
  if (dbUrl && dbUrl.startsWith("pglite://")) {
    const rawPath = dbUrl.replace("pglite://", "");
    candidate = path.isAbsolute(rawPath) ? rawPath : path.resolve(process.cwd(), rawPath);
  } else {
    candidate = path.resolve(process.cwd(), ".data/pgdata");
  }

  // Avoid OneDrive / cloud-synced folders for PGlite WAL files because file locking causes WASM RuntimeError: unreachable
  if (candidate.toLowerCase().includes("onedrive")) {
    candidate = path.join(os.tmpdir(), "1win-tz-pgdata");
  }

  fs.mkdirSync(path.dirname(candidate), { recursive: true });
  return candidate;
}

function createPgliteState(dataDir?: string): DbState {
  if (dataDir) {
    // Clean any stale postmaster.pid left behind by an abrupt server kill
    const pidFile = path.join(dataDir, "postmaster.pid");
    if (fs.existsSync(pidFile)) {
      try {
        fs.unlinkSync(pidFile);
      } catch {
        // ignore
      }
    }
  }

  const pglite = dataDir ? new PGlite(dataDir) : new PGlite();
  const db = drizzlePglite(pglite, { schema });

  return {
    db,
    driver: "pglite",
    pglite,
    rawExec: async (sql: string) => {
      await pglite.waitReady;
      await pglite.exec(sql);
    },
  };
}

function createDbState(): DbState {
  const dbUrl = process.env.DATABASE_URL?.trim();

  if (dbUrl && (dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://"))) {
    const needsSsl =
      process.env.DATABASE_SSL === "true" ||
      dbUrl.includes("sslmode=require") ||
      dbUrl.includes("render.com") ||
      dbUrl.includes("supabase.co") ||
      dbUrl.includes("supabase.com") ||
      dbUrl.includes("neon.tech");
    const pool = new Pool({
      connectionString: dbUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    });
    const db = drizzlePg(pool, { schema });
    return {
      db,
      driver: "pg",
      pool,
      rawExec: async (sql: string) => {
        await pool.query(sql);
      },
    };
  }

  const dataDir = resolveLocalPgliteDir(dbUrl);
  return createPgliteState(dataDir);
}

export function getDbState(): DbState {
  if (!globalForDb.__oneWinTzDb) {
    globalForDb.__oneWinTzDb = createDbState();
  }
  return globalForDb.__oneWinTzDb;
}

export function getDb(): AppDatabase {
  return getDbState().db;
}

export async function runSqlMigrations(): Promise<void> {
  const state = getDbState();
  const sqlDir = path.resolve(process.cwd(), "src/db/sql");
  const files = fs
    .readdirSync(sqlDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    const migrationSql = fs.readFileSync(path.join(sqlDir, file), "utf8");
    await state.rawExec(migrationSql);
  }
}

/**
 * Ensures schema is migrated and initial dev seed exists (safe & idempotent).
 * Auto-recovers cleanly if local PGlite disk state was corrupted by an abrupt restart.
 */
export async function ensureDatabaseReady(): Promise<AppDatabase> {
  let state = getDbState();
  if (state.bootstrapped) return state.db;

  if (!state.bootstrapPromise) {
    state.bootstrapPromise = (async () => {
      try {
        await runSqlMigrations();
      } catch (err) {
        if (state.driver === "pglite") {
          console.warn(
            "[1WIN TZ] Local PGlite state failed to boot; recovering with fresh database instance...",
            err
          );
          const dataDir = resolveLocalPgliteDir(process.env.DATABASE_URL?.trim());
          if (dataDir && fs.existsSync(dataDir)) {
            try {
              fs.rmSync(dataDir, { recursive: true, force: true });
            } catch {
              // ignore cleanup errors
            }
          }
          // Fall back cleanly to fresh directory or memory if disk is still locked
          try {
            globalForDb.__oneWinTzDb = createPgliteState(dataDir);
            state = globalForDb.__oneWinTzDb;
            await runSqlMigrations();
          } catch {
            globalForDb.__oneWinTzDb = createPgliteState(undefined);
            state = globalForDb.__oneWinTzDb;
            await runSqlMigrations();
          }
        } else {
          throw err;
        }
      }

      if (process.env.SKIP_AUTO_SEED !== "true") {
        const { seedDatabaseIfEmpty, ensureDemoPolishSeed } = await import("./seed-data");
        await seedDatabaseIfEmpty(state.db);
        await ensureDemoPolishSeed(state.db);
      }
      state.bootstrapped = true;
    })().catch((err) => {
      state.bootstrapPromise = undefined;
      throw err;
    });
  }

  await state.bootstrapPromise;
  return getDbState().db;
}

export function resetTestDbState() {
  globalForDb.__oneWinTzDb = undefined;
}
