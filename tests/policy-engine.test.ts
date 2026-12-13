import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateToolCall } from "../src/modules/policies/policyEngine";
import type { Policy } from "../src/modules/policies/policy.repository";

function makePolicy(overrides: Partial<Policy>): Policy {
  return { id: "p", name: "test", ruleType: "block_tool", toolName: "*", amountThresholdCents: null, isActive: true, createdAt: "", ...overrides };
}

describe("evaluateToolCall", () => {
  it("allows when no policy matches", () => {
    assert.equal(evaluateToolCall([], { toolName: "db.query", amountCents: 0 }).action, "allow");
  });

  it("blocks a blocked tool", () => {
    const policies = [makePolicy({ toolName: "db.drop" })];
    assert.equal(evaluateToolCall(policies, { toolName: "db.drop", amountCents: 0 }).action, "block");
  });

  it("asks for approval only when the amount is OVER the threshold", () => {
    const policies = [makePolicy({ ruleType: "approval_over_amount", toolName: "stripe.refund", amountThresholdCents: 5_000 })];
    assert.equal(evaluateToolCall(policies, { toolName: "stripe.refund", amountCents: 5_000 }).action, "allow");
    assert.equal(evaluateToolCall(policies, { toolName: "stripe.refund", amountCents: 5_001 }).action, "require_approval");
  });

  it("a block beats an approval rule", () => {
    const policies = [
      makePolicy({ ruleType: "approval_over_amount", toolName: "stripe.refund", amountThresholdCents: 100 }),
      makePolicy({ toolName: "stripe.refund" }),
    ];
    assert.equal(evaluateToolCall(policies, { toolName: "stripe.refund", amountCents: 9_999 }).action, "block");
  });

  it("ignores disabled policies", () => {
    const policies = [makePolicy({ toolName: "db.drop", isActive: false })];
    assert.equal(evaluateToolCall(policies, { toolName: "db.drop", amountCents: 0 }).action, "allow");
  });
});
