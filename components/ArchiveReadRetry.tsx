"use client";

import { useRouter } from "next/navigation";

export function ArchiveReadRetry({ jobs = "Archived jobs" }: { jobs?: string }) {
  const router = useRouter();
  return (
    <p className="text-sm">
      {jobs} did not load.{" "}
      <button type="button" className="underline underline-offset-4" onClick={() => router.refresh()}>Retry</button>
    </p>
  );
}
