"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ApprovalActions({ approvalId }: { approvalId: string }) {
  const router = useRouter();
  const [isWorking, setIsWorking] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function decide(decision: "approve" | "reject") {
    setIsWorking(true);
    setErrorMessage("");
    const response = await fetch(`/api/approvals/${approvalId}/${decision}`, { method: "POST" });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setErrorMessage(body.error ?? "Something went wrong");
    }
    setIsWorking(false);
    router.refresh(); // reload the queue either way, so a lost race shows the real state
  }

  return (
    <div className="flex w-full flex-col gap-1 sm:w-auto sm:items-end">
      <div className="flex gap-2">
        <button
          disabled={isWorking}
          onClick={() => decide("approve")}
          className="flex-1 rounded-md bg-emerald-600 px-4 py-2 sm:flex-none sm:px-3 sm:py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          Approve
        </button>
        <button
          disabled={isWorking}
          onClick={() => decide("reject")}
          className="flex-1 rounded-md bg-red-600 px-4 py-2 sm:flex-none sm:px-3 sm:py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
        >
          Reject
        </button>
      </div>
      {errorMessage && <span className="text-xs text-red-600 dark:text-red-400">{errorMessage}</span>}
    </div>
  );
}
