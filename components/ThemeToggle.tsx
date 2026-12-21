"use client";

import { Button } from "glisse";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export function ThemeToggle() {
  const [mounted, setMounted] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";
  const next = dark ? "light" : "dark";
  return (
    <Button size="lg" icon={dark ? <Sun /> : <Moon />} disabled={!mounted}
      data-tour="theme-toggle" aria-label={`Switch to ${next} mode`}
      onClick={() => setTheme(next)} />
  );
}
