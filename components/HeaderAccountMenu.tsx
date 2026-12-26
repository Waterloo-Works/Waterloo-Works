"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

// Opens on a press, not on hover, so a phone or a keyboard can open and close it.
export default function HeaderAccountMenu({ initials, children }: { initials: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="w-9 h-9 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-medium hover:bg-primary/90 transition-colors"
        aria-label="User menu"
        aria-expanded={open}
        aria-controls={panelId}
      >
        {initials}
      </button>
      <div
        id={panelId}
        className={`absolute right-0 mt-3 w-56 rounded-2xl border border-border bg-card shadow-sm transition-all duration-200 z-50 ${open ? "visible opacity-100" : "invisible opacity-0"}`}
      >
        {children}
      </div>
    </div>
  );
}
