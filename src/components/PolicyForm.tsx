"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const INPUT_CLASS =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950";

export function PolicyForm() {
  const router = useRouter();
  const [ruleType, setRuleType] = useState<"approval_over_amount" | "block_tool">("approval_over_amount");
  const [errorMessage, setErrorMessage] = useState("");

  async function createPolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const thresholdDollars = Number(form.get("thresholdDollars"));

    const response = await fetch("/api/policies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        ruleType,
        toolName: form.get("toolName"),
        amountThresholdCents: ruleType === "approval_over_amount" ? Math.round(thresholdDollars * 100) : null,
      }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setErrorMessage(body.error ?? "Could not create policy");
      return;
    }
    setErrorMessage("");
    (event.target as HTMLFormElement).reset();
    router.refresh();
  }

  return (
    <form onSubmit={createPolicy} className="grid gap-3 sm:grid-cols-2">
      <input name="name" required placeholder="Rule name, e.g. Big refunds need approval" className={INPUT_CLASS} />
      <input name="toolName" required placeholder="Tool, e.g. stripe.refund (or * for all)" className={INPUT_CLASS} />
      <select value={ruleType} onChange={(e) => setRuleType(e.target.value as typeof ruleType)} className={INPUT_CLASS}>
        <option value="approval_over_amount">Ask a human when amount is over…</option>
        <option value="block_tool">Always block this tool</option>
      </select>
      {ruleType === "approval_over_amount" ? (
        <input name="thresholdDollars" type="number" min="0" step="0.01" required placeholder="Threshold in dollars" className={INPUT_CLASS} />
      ) : (
        <div className="self-center text-sm text-slate-500 dark:text-slate-400">No amount needed for block rules.</div>
      )}
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className="rounded-md bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300">
          Add policy
        </button>
        {errorMessage && <span className="text-sm text-red-600 dark:text-red-400">{errorMessage}</span>}
      </div>
    </form>
  );
}
