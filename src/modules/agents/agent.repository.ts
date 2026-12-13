import type { Db } from "@/lib/db/types";
import { NotFoundError } from "@/lib/errors";

export type Agent = { id: string; name: string };

export async function findAgentByName(db: Db, agentName: string): Promise<Agent> {
  const result = await db.query<Agent>("SELECT id, name FROM agents WHERE name = $1", [agentName]);
  if (result.rows.length === 0) {
    throw new NotFoundError(`Agent "${agentName}" does not exist`);
  }
  return result.rows[0];
}

// Creates an agent together with its daily budget (used by the stress test).
export async function createAgentWithBudget(
  db: Db,
  agentName: string,
  dailyLimitCents: number,
): Promise<Agent> {
  const agentResult = await db.query<Agent>(
    "INSERT INTO agents (name) VALUES ($1) RETURNING id, name",
    [agentName],
  );
  const agent = agentResult.rows[0];
  await db.query("INSERT INTO budgets (agent_id, daily_limit_cents) VALUES ($1, $2)", [
    agent.id,
    dailyLimitCents,
  ]);
  return agent;
}
