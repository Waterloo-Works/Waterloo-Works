"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { signOut } from "@/app/actions/auth";
import { accountLabel } from "@/lib/accountLabel";
import { logOut } from "@/lib/auth/logOut";

interface SidebarProfileMenuProps {
  user: {
    email?: string;
    user_metadata?: {
      full_name?: string;
    };
  } | null;
  isAdmin: boolean;
}

export function SidebarProfileMenu({ user, isAdmin }: SidebarProfileMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [loggingOut, startLogOut] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // The sidebar's glass panel is the containing block for fixed children, so a full-screen
  // backdrop inside it only covers the sidebar; listening on the document closes the menu
  // from a press anywhere on the page, and from keyboard focus landing anywhere outside it.
  // focusin rather than blur: blur also fires when the window loses focus, or when a press on a
  // row that takes no focus (as in Safari) sends focus to the body before the row's click lands.
  useEffect(() => {
    if (!isOpen) return;
    const closeIfOutside = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // On a phone the sidebar closes on this key too, and may already have moved the focus to its own opener.
        if (menuRef.current?.contains(document.activeElement)) buttonRef.current?.focus();
        setIsOpen(false);
      }
      // Tab from the page's last stop moves focus into the browser itself, which sends the document
      // no focusin, so look where focus went once the native move is done. With Ctrl, Alt or Cmd,
      // Tab switches browser tabs or windows instead of moving through the page.
      if (event.key === "Tab" && !event.ctrlKey && !event.altKey && !event.metaKey) {
        setTimeout(() => {
          if (!document.hasFocus() || !menuRef.current?.contains(document.activeElement)) setIsOpen(false);
        });
      }
    };
    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("focusin", closeIfOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", closeIfOutside);
      document.removeEventListener("focusin", closeIfOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  const { name, initials } = accountLabel(user);

  const handleLogOut = () => {
    startLogOut(() => logOut(signOut));
  };

  if (!user) {
    return (
      <div className="p-3">
        <Link
          href="/login"
          className="flex items-center justify-center rounded-full border border-sidebar-border px-4 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
        >
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div ref={menuRef} className="p-3 relative">
      <button
        ref={buttonRef}
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm transition-colors hover:bg-sidebar-accent"
        aria-label="User menu"
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground text-xs font-medium shadow-sm">
          {initials}
        </div>
        <div className="flex-1 text-left overflow-hidden">
          <p className="truncate text-sm font-medium text-sidebar-foreground">
            {name}
          </p>
          <p className="truncate text-xs text-sidebar-foreground/60">{user.email}</p>
        </div>
      </button>

      {isOpen && (
        /* Opens upward over the navigation, as wide as its rows, with a solid fill so no row shows through. */
        <div className="absolute bottom-full inset-x-0 mb-2 z-50 rounded-2xl border border-sidebar-border bg-sidebar shadow-lg">
          <div className="py-2">
            <Link
              href="/profile"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-4 py-2.5 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent"
            >
              <span>Profile</span>
            </Link>
            <Link
              href="/my-jobs"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-4 py-2.5 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent"
            >
              <span>My Job Submissions</span>
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-4 py-2.5 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent"
              >
                <span>Admin</span>
              </Link>
            )}
            <div className="my-1 border-t border-sidebar-border" />
            <button
              onClick={handleLogOut}
              disabled={loggingOut}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent disabled:opacity-60"
            >
              <span>{loggingOut ? "Logging out…" : "Log out"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
