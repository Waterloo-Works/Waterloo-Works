"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { toast } from "sonner";
import { useBookmarkedIds, useToggleBookmark } from "@/hooks/useBookmarks";
import { actionError } from "@/lib/actionError";
import { placeClearOf, WIDE_PAGE } from "@/lib/messagePlace";
import posthog from 'posthog-js';

export default function BookmarkButton({ jobId, initial, onAccent, inDetails }: { jobId: string; initial: boolean; onAccent?: boolean; inDetails?: boolean }) {
  // Local fallback until query loads
  const [local, setLocal] = useState(initial);
  useEffect(() => { setLocal(initial); }, [initial]);
  const { data, waiting } = useBookmarkedIds();
  const isInCache = useMemo(() => (data?.ids ? data.ids.includes(jobId) : undefined), [data, jobId]);
  const pressed = waiting.filter((press) => press.jobId === jobId).pop()?.wanted;
  const bookmarked = isInCache ?? pressed ?? local;
  const { mutateAsync } = useToggleBookmark();
  const router = useRouter();
  const mark = useRef<HTMLButtonElement>(null);
  const place = () => ({ position: placeClearOf(mark.current, inDetails) });

  const onClick = () => {
    const next = !bookmarked;
    posthog.capture('job_bookmark_toggled', { job_id: jobId, bookmarked: next });
    (async () => {
      try {
        const res = await mutateAsync({ jobId, wanted: next });
        if (!res.success) {
          if (res.error === "Not authenticated") {
            // The sign-in page opens next. On a narrow screen its form reaches the bottom, so there the message stays at the top.
            toast("Sign in to save", window.innerWidth < WIDE_PAGE ? undefined : place());
            router.push("/login?next=" + encodeURIComponent(window.location.pathname + window.location.search));
          } else if (res.error) {
            toast.error(res.error, place());
          } else {
            toast.error("Could not update bookmark", place());
          }
          return;
        }
        setLocal(res.bookmarked);
        toast(res.bookmarked ? "Saved" : "Removed", place());
      } catch (e) {
        toast.error(actionError(e, "Could not update bookmark"), place());
      }
    })();
  };

  return (
    <button
      ref={mark}
      aria-label={bookmarked ? "Remove bookmark" : "Save job"}
      aria-pressed={bookmarked}
      onClick={onClick}
      className={"rounded-full p-2 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 transition active:scale-95 dark:text-zinc-300 dark:hover:bg-zinc-800 " +
        (onAccent ? "text-accent-foreground hover:text-zinc-700 focus-visible:ring-accent-foreground" : "text-zinc-700 focus-visible:ring-ring")}
    >
      {bookmarked ? <BookmarkCheck className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}
    </button>
  );
}
