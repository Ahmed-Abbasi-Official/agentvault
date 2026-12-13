// Runs every .sql file in db/migrations once, in filename order.
// Usage: npm run db:migrate   (add "-- seed" flag via npm run db:seed)
import { config } from "dotenv";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Pool } from "pg";
import { getPool } from "../src/lib/db/pool";

config({ path: ".env.local" });

// Migrations prefer the session-mode connection (DIRECT_URL); the app itself uses DATABASE_URL.
if (process.env.DIRECT_URL) process.env.DATABASE_URL = process.env.DIRECT_URL;

const MIGRATIONS_DIR = join(process.cwd(), "db", "migrations");
const SEED_FILE = join(process.cwd(), "db", "seed.sql");

async function listAppliedMigrations(pool: Pool): Promise<Set<string>> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const result = await pool.query("SELECT filename FROM schema_migrations");
  return new Set(result.rows.map((row) => row.filename));
}

// Each file runs inside one transaction: it either fully applies or not at all.
async function applyMigrationFile(pool: Pool, filename: string): Promise<void> {
  const sql = readFileSync(join(MIGRATIONS_DIR, filename), "utf8");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename]);
    await client.query("COMMIT");
    console.log(`applied  ${filename}`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function runMigrations(pool: Pool): Promise<void> {
  const applied = await listAppliedMigrations(pool);
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();

  for (const filename of files) {
    if (applied.has(filename)) {
      console.log(`skipped  ${filename} (already applied)`);
      continue;
    }
    await applyMigrationFile(pool, filename);
  }
}

async function runSeed(pool: Pool): Promise<void> {
  await pool.query(readFileSync(SEED_FILE, "utf8"));
  console.log("seeded   demo agents, budgets and policies");
}

async function main(): Promise<void> {
  const shouldSeed = process.argv.includes("--seed");
  const pool = getPool();
  try {
    await runMigrations(pool);
    if (shouldSeed) await runSeed(pool);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Migration failed:", error.message);
  process.exit(1);
});
