"use client";

import { useRouter } from "next/navigation";

export function PolicyRowActions({ policyId, isActive }: { policyId: string; isActive: boolean }) {
  const router = useRouter();

  async function toggleActive() {
    await fetch(`/api/policies/${policyId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !isActive }),
    });
    router.refresh();
  }

  async function remove() {
    await fetch(`/api/policies/${policyId}`, { method: "DELETE" });
    router.refresh();
  }

  const buttonClass = "rounded-md border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800";

  return (
    <div className="flex justify-end gap-2">
      <button onClick={toggleActive} className={buttonClass}>
        {isActive ? "Disable" : "Enable"}
      </button>
      <button onClick={remove} className={`${buttonClass} text-red-600 dark:text-red-400`}>
        Delete
      </button>
    </div>
  );
}
