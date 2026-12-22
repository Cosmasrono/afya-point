"use client";

import { useEffect, useState } from "react";

/** The current time, refreshed every `intervalMs`. A render-safe Date.now():
 *  screens comparing against "now" (overdue, upcoming, today) stay correct
 *  without reading the clock during render. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
