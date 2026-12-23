"use client";

import { useState, useTransition } from "react";
import { createListingToken, revokeListingToken } from "@/app/actions/agent-token";

export function TokenControl({ active }: { active: boolean }) {
  const [key, setKey] = useState("");
  const [exists, setExists] = useState(active);
  const [status, setStatus] = useState("");
  const [busy, start] = useTransition();

  const manage = (create: boolean) => start(async () => {
    try {
      if (create) {
        setKey(await createListingToken());
        setStatus("Copy your token now. You will only see it once.");
      } else {
        await revokeListingToken();
        setKey("");
        setStatus("Token revoked.");
      }
      setExists(create);
    } catch { setStatus("Could not update your token. Please sign in again."); }
  });

  return <div className="mt-4 space-y-3">
    <button disabled={busy} onClick={() => manage(!exists)} className="rounded-lg bg-primary text-primary-foreground py-2.5 px-4">
      {exists ? "Revoke submission token" : "Create submission token"}
    </button>
    {status && <p role="status">{status}</p>}
    {key && <div className="flex gap-3">
      <input type="password" readOnly value={key} aria-label="Submission token" className="w-36 min-w-0 flex-1 rounded border bg-background px-3" />
      <button onClick={async () => {
        try { await navigator.clipboard.writeText(key); setStatus("Copied. Store this token privately."); }
        catch { setStatus("Copy from the token field manually."); }
      }} className="rounded-lg border px-4 py-2">Copy</button>
    </div>}
  </div>;
}
