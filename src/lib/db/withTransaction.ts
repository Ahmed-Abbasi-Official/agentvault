import type { PoolClient } from "pg";
import { getPool } from "./pool";

// Runs `work` inside one database transaction.
// - work finishes normally  -> COMMIT (everything is saved)
// - work throws any error   -> ROLLBACK (nothing is saved), error is re-thrown
// This is the single place where Atomicity is guaranteed for the whole app.
export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
