"use client";

import { useMemo } from "react";
import { mutationOptions, useMutation, useMutationState, useQuery } from "@tanstack/react-query";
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

// Every button in a list uses these, and the library tells all of them when one button's options change.
// One unchanging object keeps a redraw of the list silent.
const pressOptions = mutationOptions({
  mutationKey: pressKey,
  mutationFn: async ({ jobId, wanted }: Press) => await setBookmark(jobId, wanted),
  // A list read before this press is stored must not land after it.
  onMutate: (_press, { client }) => client.cancelQueries({ queryKey: idsKey }),
  onSuccess: (res, press, _context, { client }) => {
    if (res.success) {
      client.setQueryData<{ ids: string[] }>(idsKey, (list) => list && { ids: withPress(list.ids, press) });
    }
  },
  onSettled: (_res, _error, _press, _context, { client }) => {
    client.invalidateQueries({ queryKey: idsKey });
  },
});

export function useToggleBookmark() {
  return useMutation(pressOptions);
}
