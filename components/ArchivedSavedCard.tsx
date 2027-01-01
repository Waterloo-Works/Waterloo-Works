"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { BookmarkCheck } from "lucide-react";
import { toast } from "sonner";
import FaviconImage from "@/components/FaviconImage";
import { removeBookmark } from "@/app/actions/bookmarks";
import { actionError } from "@/lib/actionError";
import type { ArchiveSummary } from "@/lib/jobs/archive";

export function ArchivedSavedCard({ job }: { job: ArchiveSummary }) {
  const router = useRouter();
  const cache = useQueryClient();
  const [gone, setGone] = useState(false);
  const [pending, setPending] = useState(false);
  if (gone) return null;
  return (
    <article className="ph-no-capture flex h-full flex-col gap-2 rounded-2xl border bg-card px-4 pb-4 pt-3">
      <div className="flex min-h-9 items-center gap-2.5">
        <FaviconImage src={job.companyImageUrl} company={job.company} alt="" className="size-8" />
        <span className="min-w-0 break-words text-sm text-muted-foreground">{job.company}</span>
        <button
          type="button"
          aria-label={"Remove " + job.position + " from Saved"}
          title="Remove from Saved"
          disabled={pending}
          className="ml-auto flex size-10 shrink-0 items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-60 dark:text-zinc-300 dark:hover:bg-zinc-800"
          onClick={async () => {
            setPending(true);
            try {
              const result = await removeBookmark(job.id);
              if (!result.success) {
                toast.error(result.error === "Not authenticated" ? "Sign in to remove" : result.error);
                return;
              }
              setGone(true);
              await cache.invalidateQueries({ queryKey: ["bookmarks", "ids"] });
              router.refresh();
            } catch (error) {
              toast.error(actionError(error, "Could not update bookmark"));
            } finally {
              setPending(false);
            }
          }}
        >
          <BookmarkCheck className="size-5" aria-hidden />
        </button>
      </div>
      <h3 className="break-words font-header text-xl leading-tight tracking-tight-02">{job.position}</h3>
      <p className="mt-auto break-words text-[13px] leading-5 text-muted-foreground">{job.location}</p>
      <time dateTime={job.archivedAt} className="text-sm font-medium">{job.label}</time>
    </article>
  );
}
