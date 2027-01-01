"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { archiveJob } from "@/app/actions/archive";
import { unconfirmed } from "@/lib/jobs/unconfirmed";
import { actionError, outOfDateText } from "@/lib/actionError";

export function ArchiveListing({ jobId, revision, position }: { jobId: string; revision: string; position: string }) {
  const router = useRouter();
  const field = useId();
  const confirm = useId();
  const [open, setOpen] = useState(false);
  const [evidence, setEvidence] = useState("");
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    setOpen(false);
    setEvidence("");
    setChecked(false);
    setError(null);
    setPending(false);
  }, [revision, position]);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm underline underline-offset-4">
        Archive
      </button>
    );
  }
  return (
    <form
      className="ph-no-capture mt-4 flex max-w-xl flex-col gap-3"
      onSubmit={async event => {
        event.preventDefault();
        if (pending) return;
        setPending(true);
        setError(null);
        try {
          const result = await archiveJob(jobId, revision, evidence, checked ? position : "");
          if (!result.success) {
            setError(result.error ?? unconfirmed.archiveNote);
            return;
          }
          router.push("/admin/archived");
          router.refresh();
        } catch (err) {
          setError(actionError(err, unconfirmed.archiveNote, outOfDateText));
        } finally {
          setPending(false);
        }
      }}
    >
      <label htmlFor={field} className="text-sm">What showed it was closed</label>
      <textarea
        id={field}
        autoFocus
        required
        value={evidence}
        onChange={event => setEvidence(event.target.value)}
        className="min-h-24 break-words rounded-xl border bg-card px-3 py-2 text-sm"
      />
      <label htmlFor={confirm} className="flex min-h-11 items-center gap-2 text-sm">
        <input id={confirm} type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} />
        <span className="break-words">{position} is closed</span>
      </label>
      <button type="submit" disabled={!checked} aria-disabled={pending || undefined} className="inline-flex min-h-11 w-fit items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60 aria-disabled:opacity-60">
        Archive
      </button>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
    </form>
  );
}
