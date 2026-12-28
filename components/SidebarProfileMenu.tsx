"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { signOut } from "@/app/actions/auth";

interface SidebarProfileMenuProps {
  user: {
    email?: string;
    user_metadata?: {
      full_name?: string;
    };
  } | null;
  isAdmin: boolean;
  waterloo: boolean;
}

export function SidebarProfileMenu({ user, isAdmin, waterloo }: SidebarProfileMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [loggingOut, startLogOut] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);
  const addressRowId = useId();

  // The sidebar's glass panel is the containing block for fixed children, so a full-screen
  // backdrop inside it only covers the sidebar; listening on the document closes the menu
  // from a press anywhere on the page.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  const initials = (() => {
    if (user?.user_metadata?.full_name) {
      const parts = String(user.user_metadata.full_name).trim().split(/\s+/);
      if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
      return parts[0][0].toUpperCase();
    }
    return (user?.email?.[0] || "U").toUpperCase();
  })();

  const handleLogOut = () => {
    startLogOut(async () => {
      await signOut();
    });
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
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-sm transition-colors hover:bg-sidebar-accent"
        aria-label="User menu"
        aria-haspopup="true"
        aria-expanded={isOpen}
        // The fixed label hides the button's text from screen readers, so the tagged row is its description.
        aria-describedby={waterloo ? addressRowId : undefined}
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground text-xs font-medium shadow-sm">
          {initials}
        </div>
        <div className="flex-1 text-left overflow-hidden">
          <p className="truncate text-sm font-medium text-sidebar-foreground">
            {user.user_metadata?.full_name || user.email}
          </p>
          {/* The tag wraps onto its own line when the address leaves no room, so the narrow desktop sidebar keeps the address. */}
          <p id={addressRowId} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-sidebar-foreground/60">
            <span className="max-w-full truncate">{user.email}</span>
            {waterloo && (
              <span className="rounded-full border border-sidebar-border px-1.5 text-sidebar-foreground/80">Waterloo</span>
            )}
          </p>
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
