"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { lastSearchHref } from "@/lib/search/lastSearch";

// Shown only when a search was made in this tab, so a job opened from elsewhere has no dead link.
export function BackToResults() {
  const [href, setHref] = useState<string | null>(null);
  useEffect(() => setHref(lastSearchHref()), []);
  if (!href) return null;
  return <Link href={href} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
    <ArrowLeft size={14} aria-hidden /> Back to results
  </Link>;
}
