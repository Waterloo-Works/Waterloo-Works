"use client";

import { useState, useTransition } from "react";
import { CopyButton } from "@/components/CopyButton";
import { createListingToken, revokeListingToken } from "@/app/actions/agent-token";
import { actionError } from "@/lib/actionError";

export function TokenControl({ active }: { active: boolean }) {
  const [key, setKey] = useState("");
  const [exists, setExists] = useState(active);
  const [status, setStatus] = useState("");
  const [busy, start] = useTransition();

  const manage = (create: boolean) => start(async () => {
    try {
      if (create) {
        setKey(await createListingToken());
        setStatus("Store this token privately. You’ll only see it once.");
      } else {
        await revokeListingToken();
        setKey("");
        setStatus("Token revoked.");
      }
      setExists(create);
    } catch (error) { setStatus(actionError(error, "Could not update your token. Please sign in again.")); }
  });

  return <div className="mt-4 space-y-3">
    <button disabled={busy} onClick={() => manage(!exists)} className="rounded-lg bg-primary text-primary-foreground py-2.5 px-4">
      {exists ? "Revoke submission token" : "Create submission token"}
    </button>
    {status && <p role="status">{status}</p>}
    {key && <div className="flex flex-wrap gap-2">
      <input type="password" readOnly value={key} aria-label="Submission token" className="w-36 min-w-0 flex-1 rounded border bg-background px-3" />
      <CopyButton value={key} label="Copy submission token" className="border" />
    </div>}
  </div>;
}
