"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Re-fetches the server data of the current page every few seconds ("live" feel).
export function AutoRefresh({ everySeconds }: { everySeconds: number }) {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), everySeconds * 1000);
    return () => clearInterval(timer);
  }, [router, everySeconds]);

  return null;
}
