"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./ThemeToggle";

const PAGES = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/approvals", label: "Approvals" },
  { href: "/policies", label: "Policies" },
  { href: "/audit-log", label: "Audit Log" },
];

export function NavBar() {
  const currentPath = usePathname();

  return (
    <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
        <Link href="/dashboard" className="text-lg font-bold tracking-tight">
          🛡 AgentVault
        </Link>
        <nav className="flex flex-1 flex-wrap gap-1">
          {PAGES.map((page) => {
            const isActive = currentPath.startsWith(page.href);
            return (
              <Link
                key={page.href}
                href={page.href}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  isActive
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {page.label}
              </Link>
            );
          })}
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}
