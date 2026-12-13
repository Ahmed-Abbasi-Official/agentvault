import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { getPool } from "../src/lib/db/pool";
import { createAgentWithBudget } from "../src/modules/agents/agent.repository";

// Tests use DATABASE_URL. Point it at a local/test database, not production.
config({ path: ".env.local", quiet: true });

export function createTestAgent(dailyLimitCents: number) {
  return createAgentWithBudget(getPool(), `stress-test-${randomUUID().slice(0, 8)}`, dailyLimitCents);
}

export async function closeDatabase(): Promise<void> {
  await getPool().end();
}
