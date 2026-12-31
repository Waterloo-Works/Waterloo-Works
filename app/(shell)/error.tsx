"use client";

import { useEffect } from "react";

export default function ShellError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    // Log for debugging; in production this could send to an error service
    // but we avoid external calls here.
    console.error("Shell route error:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-3xl px-8 py-20">
      <h1 className="font-header text-2xl font-semibold text-foreground">Something went wrong</h1>
      <p className="mt-2 font-body text-muted-foreground">
        If it keeps happening in Safari, turn off extensions.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <button onClick={() => window.location.reload()} className="rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground hover:bg-muted">
          Reload page
        </button>
        <a href="/explore" className="rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground hover:bg-muted">
          Back to Explore
        </a>
      </div>
      {process.env.NODE_ENV !== "production" && (
        <pre className="mt-6 overflow-auto rounded-xl border border-border bg-card p-4 text-xs text-foreground shadow-sm">
          {String(error?.stack || error?.message)}
        </pre>
      )}
    </div>
  );
}
