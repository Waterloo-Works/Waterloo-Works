import Link from "next/link";
import { quickSearches } from "@/lib/exploreQuickSearches";

// Shared by the Explore page and its loading view, so the links work while jobs load.
export default function ExploreQuickSearches() {
  return (
    <nav aria-label="Quick searches" className="mt-5 flex flex-wrap gap-2">
      {quickSearches.map(s => (
        <Link key={s.label} href={{ pathname: "/job-search", query: s.query }}
          className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-sm hover:bg-muted">
          {s.label}
        </Link>
      ))}
    </nav>
  );
}
