"use client";

import { useEffect, useRef, useState } from "react";

export type CopyStatus = "Copy" | "Copied" | "Selected";

// When the browser refuses the clipboard, select() must leave the text selected so the
// person can copy it by hand; the status then reads Selected instead of Copied.
export function useCopy(value: string, select: () => void, resetMs = 2200) {
  const [status, setStatus] = useState<CopyStatus>("Copy");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
    } catch {
      select();
      setStatus("Selected");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("Copy"), resetMs);
  }

  return [status, copy] as const;
}
