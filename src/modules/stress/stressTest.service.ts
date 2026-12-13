import { randomUUID } from "node:crypto";
import { getPool } from "@/lib/db/pool";
import { createAgentWithBudget } from "@/modules/agents/agent.repository";
import { approveRequest } from "@/modules/approvals/approval.service";
import { getBudgetForAgent } from "@/modules/budget/budget.repository";
import { handleToolCall, type GatewayResult } from "@/modules/gateway/gateway.service";
import { verifyLedgerIntegrity } from "@/modules/ledger/ledger.repository";

// Live demo of the ACID guarantees. Each run uses a brand new temporary agent,
// so runs never affect each other or the real demo agents.

export type StressScenario = "parallel_budget" | "double_approve" | "duplicate_calls";

export type StressCheck = { name: string; passed: boolean; detail: string };

export type StressReport = {
  scenario: StressScenario;
  title: string;
  durationMs: number;
  checks: StressCheck[];
  allPassed: boolean;
};

function check(name: string, passed: boolean, detail: string): StressCheck {
  return { name, passed, detail };
}

function countOutcome(results: GatewayResult[], outcome: string): number {
  return results.filter((result) => result.outcome === outcome).length;
}

async function createTemporaryAgent(dailyLimitCents: number) {
  return createAgentWithBudget(getPool(), `stress-${randomUUID().slice(0, 8)}`, dailyLimitCents);
}

async function chainCheck(): Promise<StressCheck> {
  const integrity = await verifyLedgerIntegrity(getPool());
  return check(
    "Ledger hash chain is intact",
    integrity.valid,
    integrity.valid ? `${integrity.checkedEntries} entries verified` : `broken at #${integrity.brokenAtSeq}: ${integrity.reason}`,
  );
}

// 50 agents' calls hit one $100 budget at the same time. Each costs $5, so only 20 may succeed.
async function runParallelBudgetScenario(): Promise<StressCheck[]> {
  const agent = await createTemporaryAgent(10_000);
  const results = await Promise.all(
    Array.from({ length: 50 }, (_, index) =>
      handleToolCall({ agentName: agent.name, idempotencyKey: `call-${index}`, toolName: "stripe.charge", amountCents: 500, payload: {} }),
    ),
  );
  const budget = await getBudgetForAgent(getPool(), agent.id);

  return [
    check("Exactly 20 calls executed", countOutcome(results, "executed") === 20, `${countOutcome(results, "executed")} executed`),
    check("30 calls refused (budget exceeded)", countOutcome(results, "budget_exceeded") === 30, `${countOutcome(results, "budget_exceeded")} refused`),
    check("Spent exactly $100.00", budget.spentCents === 10_000, `spent ${budget.spentCents} cents`),
    check("Nothing left reserved", budget.reservedCents === 0, `reserved ${budget.reservedCents} cents`),
    check("Never overspent", budget.spentCents + budget.reservedCents <= budget.dailyLimitCents, `limit ${budget.dailyLimitCents} cents`),
  ];
}

// Two admins press "Approve" on the same refund at the same moment. Only one may win.
async function runDoubleApproveScenario(): Promise<StressCheck[]> {
  const agent = await createTemporaryAgent(20_000);
  const pending = await handleToolCall({ agentName: agent.name, idempotencyKey: "big-refund", toolName: "stripe.refund", amountCents: 8_000, payload: {} });
  if (!pending.approvalId) throw new Error("Expected the refund to wait for approval");

  const attempts = await Promise.allSettled([approveRequest(pending.approvalId, "admin-alice"), approveRequest(pending.approvalId, "admin-bob")]);
  const winners = attempts.filter((attempt) => attempt.status === "fulfilled").length;
  const budget = await getBudgetForAgent(getPool(), agent.id);

  const executedEntries = await getPool().query("SELECT 1 FROM ledger_entries WHERE tool_call_id = $1 AND event_type = 'call_executed'", [pending.toolCallId]);

  return [
    check("Exactly one approval succeeded", winners === 1, `${winners} of 2 succeeded`),
    check("Refund executed once ($80.00 spent)", budget.spentCents === 8_000, `spent ${budget.spentCents} cents`),
    check("Only one 'executed' ledger entry", executedEntries.rowCount === 1, `${executedEntries.rowCount} entries`),
    check("Nothing left reserved", budget.reservedCents === 0, `reserved ${budget.reservedCents} cents`),
  ];
}

// An agent gets stuck in a retry loop and sends the SAME call 20 times at once.
async function runDuplicateCallsScenario(): Promise<StressCheck[]> {
  const agent = await createTemporaryAgent(10_000);
  const results = await Promise.all(
    Array.from({ length: 20 }, () =>
      handleToolCall({ agentName: agent.name, idempotencyKey: "same-key", toolName: "stripe.charge", amountCents: 500, payload: {} }),
    ),
  );
  const budget = await getBudgetForAgent(getPool(), agent.id);
  const storedCalls = await getPool().query("SELECT 1 FROM tool_calls WHERE agent_id = $1", [agent.id]);

  return [
    check("Only one call stored", storedCalls.rowCount === 1, `${storedCalls.rowCount} rows`),
    check("One real execution, 19 replays", results.filter((r) => !r.replayed).length === 1, `${results.filter((r) => r.replayed).length} replays`),
    check("Charged once ($5.00)", budget.spentCents === 500, `spent ${budget.spentCents} cents`),
  ];
}

const SCENARIOS: Record<StressScenario, { title: string; run: () => Promise<StressCheck[]> }> = {
  parallel_budget: { title: "50 parallel calls vs a $100 budget", run: runParallelBudgetScenario },
  double_approve: { title: "Two admins approve the same refund", run: runDoubleApproveScenario },
  duplicate_calls: { title: "20 duplicate calls (retry storm)", run: runDuplicateCallsScenario },
};

export async function runStressScenario(scenario: StressScenario): Promise<StressReport> {
  const startedAt = Date.now();
  const { title, run } = SCENARIOS[scenario];
  const scenarioChecks = await run();
  const checks = [...scenarioChecks, await chainCheck()];

  return {
    scenario,
    title,
    durationMs: Date.now() - startedAt,
    checks,
    allPassed: checks.every((item) => item.passed),
  };
}
