import type { Db } from "@/lib/db/types";

export type Budget = {
  agentId: string;
  dailyLimitCents: number;
  spentCents: number;
  reservedCents: number;
};

const BUDGET_COLUMNS = `
  agent_id AS "agentId",
  daily_limit_cents AS "dailyLimitCents",
  spent_cents AS "spentCents",
  reserved_cents AS "reservedCents"
`;

// ISOLATION: FOR UPDATE makes every other transaction that touches this agent's
// budget wait here until we commit. That is what stops two parallel calls from
// both seeing "$10 left" and both spending it.
async function lockBudget(db: Db, agentId: string): Promise<Budget> {
  const result = await db.query<Budget>(
    `SELECT ${BUDGET_COLUMNS} FROM budgets WHERE agent_id = $1 FOR UPDATE`,
    [agentId],
  );
  return result.rows[0];
}

export function getRemainingCents(budget: Budget): number {
  return budget.dailyLimitCents - budget.spentCents - budget.reservedCents;
}

// Step 1 of the budget life cycle: hold the money. Returns false if there is not enough left.
export async function tryReserveBudget(db: Db, agentId: string, amountCents: number): Promise<boolean> {
  const budget = await lockBudget(db, agentId);
  if (amountCents > getRemainingCents(budget)) return false;

  await db.query("UPDATE budgets SET reserved_cents = reserved_cents + $2 WHERE agent_id = $1", [
    agentId,
    amountCents,
  ]);
  return true;
}

// Step 2a: the tool ran, so held money becomes spent money.
export async function commitReservedBudget(db: Db, agentId: string, amountCents: number): Promise<void> {
  await lockBudget(db, agentId);
  await db.query(
    `UPDATE budgets
        SET reserved_cents = reserved_cents - $2,
            spent_cents    = spent_cents + $2
      WHERE agent_id = $1`,
    [agentId, amountCents],
  );
}

// Step 2b: the call was rejected or failed, so give the held money back.
export async function releaseReservedBudget(db: Db, agentId: string, amountCents: number): Promise<void> {
  await lockBudget(db, agentId);
  await db.query("UPDATE budgets SET reserved_cents = reserved_cents - $2 WHERE agent_id = $1", [
    agentId,
    amountCents,
  ]);
}

export async function getBudgetForAgent(db: Db, agentId: string): Promise<Budget> {
  const result = await db.query<Budget>(`SELECT ${BUDGET_COLUMNS} FROM budgets WHERE agent_id = $1`, [agentId]);
  return result.rows[0];
}

// Budgets shown on the dashboard (temporary stress-test agents are hidden).
export async function listBudgetsWithAgentNames(db: Db): Promise<(Budget & { agentName: string })[]> {
  const result = await db.query<Budget & { agentName: string }>(
    `SELECT a.name AS "agentName",
            b.agent_id AS "agentId",
            b.daily_limit_cents AS "dailyLimitCents",
            b.spent_cents AS "spentCents",
            b.reserved_cents AS "reservedCents"
       FROM budgets b JOIN agents a ON a.id = b.agent_id
      WHERE a.name NOT LIKE 'stress-%'
      ORDER BY a.name`,
  );
  return result.rows;
}
