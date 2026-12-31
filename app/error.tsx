"use client";

import { useEffect } from "react";
import Link from "next/link";

// Drawn inside the root layout. An <html> of its own would replace the attributes of the page's, the dark mode class included.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error("Global route error:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-3xl px-8 py-20">
      <h1 className="font-header text-2xl font-semibold text-foreground">Something went wrong</h1>
      <p className="mt-2 font-body text-muted-foreground">If it keeps happening in Safari, turn off extensions.</p>
      <div className="mt-6 flex items-center gap-3">
        <button onClick={() => window.location.reload()} className="rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground hover:bg-muted">
          Reload page
        </button>
        <Link href="/" className="rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground hover:bg-muted">Go home</Link>
      </div>
      {process.env.NODE_ENV !== "production" && (
        <pre className="mt-6 overflow-auto rounded-xl border border-border bg-card p-4 text-xs text-foreground shadow-sm">
          {String(error?.stack || error?.message)}
        </pre>
      )}
    </div>
  );
}
