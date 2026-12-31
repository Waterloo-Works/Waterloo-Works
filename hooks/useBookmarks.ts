"use client";

import { useMemo } from "react";
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { setBookmark } from "@/app/actions/bookmarks";

type Press = { jobId: string; wanted: boolean };

const idsKey = ["bookmarks", "ids"];
const pressKey = ["bookmarks", "press"];

function withPress(ids: string[], { jobId, wanted }: Press) {
  const others = ids.filter((id) => id !== jobId);
  return wanted ? [...others, jobId] : others;
}

// The cached list holds only what the server stored. Unanswered presses are laid over it, so a refused
// press uncovers the stored state by itself, even while the list cannot be read again.
export function useBookmarkedIds() {
  const { data } = useQuery<{ ids: string[] }>({
    queryKey: idsKey,
    queryFn: async () => {
      const res = await fetch("/api/bookmarks/ids", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load bookmarks");
      return res.json();
    },
  });
  const waiting = useMutationState({
    filters: { mutationKey: pressKey, status: "pending" },
    select: (mutation) => mutation.state.variables as Press,
  });
  return useMemo(() => ({ data: data && { ids: waiting.reduce(withPress, data.ids) }, waiting }), [data, waiting]);
}

export function useToggleBookmark() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: pressKey,
    mutationFn: async ({ jobId, wanted }: Press) => await setBookmark(jobId, wanted),
    // A list read before this press is stored must not land after it.
    onMutate: () => qc.cancelQueries({ queryKey: idsKey }),
    onSuccess: (res, press) => {
      if (res.success) {
        qc.setQueryData<{ ids: string[] }>(idsKey, (list) => list && { ids: withPress(list.ids, press) });
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: idsKey });
    },
  });
}
