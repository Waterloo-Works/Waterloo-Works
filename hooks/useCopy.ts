"use client";

import { useEffect, useRef, useState } from "react";

export type CopyValue = string | (() => string);
type CopyStatus = "Copy" | "Copied" | "Selected" | "Blocked";

// Resolve browser-only values such as the current origin at click time, not during SSR.
export function useCopy(value: CopyValue, select?: (text: string) => void) {
  const [status, setStatus] = useState<CopyStatus>("Copy");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    const text = typeof value === "function" ? value() : value;
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copied");
    } catch {
      // Keep the recovery message visible until the next attempt for masked values.
      if (!select) {
        clearTimeout(timer.current);
        setStatus("Blocked");
        return;
      }
      select(text);
      setStatus("Selected");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("Copy"), 1500);
  }

  return [status, copy] as const;
}
