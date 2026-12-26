"use client";

import { useEffect, useState } from "react";
import { lastSearchHref } from "@/lib/search/lastSearch";

// The Jobs link goes back to this tab's last search. The server renders the plain address first.
export function useJobsHref() {
  const [href, setHref] = useState("/job-search");
  const path = typeof window === "undefined" ? "" : window.location.pathname;
  useEffect(() => setHref(lastSearchHref() ?? "/job-search"), [path]);
  return href;
}
