import { Pool, types } from "pg";

// Postgres bigint (type 20) comes back as a string by default. Our numbers are cents
// and sequence numbers, which are far below Number.MAX_SAFE_INTEGER, so plain numbers are fine.
types.setTypeParser(20, (value) => Number(value));

// One shared pool per server process. In dev, Next reloads modules often,
// so we keep the pool on globalThis to avoid opening a new one every reload.
const globalForPool = globalThis as unknown as { agentVaultPool?: Pool };

function isLocalDatabase(connectionString: string): boolean {
  return connectionString.includes("localhost") || connectionString.includes("127.0.0.1");
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is missing. Add it to .env.local");
  }
  return new Pool({
    connectionString,
    ssl: isLocalDatabase(connectionString) ? false : { rejectUnauthorized: false }, // Supabase requires SSL
    max: 10,
  });
}

export function getPool(): Pool {
  if (!globalForPool.agentVaultPool) {
    globalForPool.agentVaultPool = createPool();
  }
  return globalForPool.agentVaultPool;
}
