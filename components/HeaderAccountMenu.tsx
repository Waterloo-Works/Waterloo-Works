"use client";

import type { ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// Opens on a press, not on hover, so a phone or a keyboard can reach it. The popover closes it on a press
// outside, on Escape and when focus moves out of it, so it never stays open behind the page or the
// phone menu. On opening, Radix would focus the first item that is not a link, which here is Log out, so
// the panel itself takes focus and Tab starts at the first row.
export default function HeaderAccountMenu({ initials, children }: { initials: string; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger
        className="w-11 h-11 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-medium hover:bg-primary/90 transition-colors"
        aria-label="User menu"
      >
        {initials}
      </PopoverTrigger>
      <PopoverContent
        aria-label="User menu"
        align="end"
        sideOffset={12}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement | null)?.focus();
        }}
        className="w-56 rounded-2xl border-border bg-card p-0 text-foreground shadow-sm"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
