"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { StressReport, StressScenario } from "@/modules/stress/stressTest.service";

const SCENARIOS: { id: StressScenario; label: string; description: string }[] = [
  { id: "parallel_budget", label: "50 parallel calls", description: "50 agents spend from one $100 budget at the same moment (Isolation)" },
  { id: "double_approve", label: "Double approve", description: "Two admins click Approve on the same refund together (Isolation + Idempotency)" },
  { id: "duplicate_calls", label: "Retry storm", description: "One agent sends the identical call 20 times (Idempotency)" },
];

export function StressTestPanel() {
  const router = useRouter();
  const [runningScenario, setRunningScenario] = useState<StressScenario | null>(null);
  const [report, setReport] = useState<StressReport | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  async function runScenario(scenario: StressScenario) {
    setRunningScenario(scenario);
    setErrorMessage("");
    try {
      const response = await fetch("/api/stress-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Stress test failed");
      setReport(body);
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Stress test failed");
    } finally {
      setRunningScenario(null);
    }
  }

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-3">
        {SCENARIOS.map((scenario) => (
          <button
            key={scenario.id}
            disabled={runningScenario !== null}
            onClick={() => runScenario(scenario.id)}
            className="rounded-lg border border-slate-300 p-3 text-left hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <div className="font-medium">{runningScenario === scenario.id ? "Running…" : scenario.label}</div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{scenario.description}</div>
          </button>
        ))}
      </div>

      {errorMessage && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{errorMessage}</p>}

      {report && (
        <div className="mt-4 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
          <div className="mb-2 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-medium">{report.title}</span>
            <span className={report.allPassed ? "font-semibold text-emerald-600" : "font-semibold text-red-600"}>
              {report.allPassed ? "ALL CHECKS PASSED" : "SOME CHECKS FAILED"} · {report.durationMs} ms
            </span>
          </div>
          <ul className="space-y-1 text-sm">
            {report.checks.map((item) => (
              <li key={item.name} className="flex flex-wrap gap-x-2">
                <span>{item.passed ? "✅" : "❌"}</span>
                <span>{item.name}</span>
                <span className="text-slate-500 dark:text-slate-400">— {item.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
