import Link from "next/link";

// Saving needs an account, so a signed-out visitor learns that on Saved instead of seeing an empty list.
// Saved's loading view shows it too, so a signed-out visitor never sees placeholder cards first.
export default function SavedSignedOut() {
  return (
    <div className="py-20 text-center">
      <h2 className="mb-2 font-header text-xl text-foreground">Sign in to see your saved jobs</h2>
      <p className="mx-auto max-w-md font-body text-muted-foreground">
        Saved jobs belong to your account. Sign in, then save any job with its bookmark icon to find it here.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href={{ pathname: "/login", query: { next: "/bookmarks" } }}
          className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">Sign in</Link>
        <Link href="/job-search" className="rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground transition-colors hover:bg-muted">Browse jobs</Link>
      </div>
    </div>
  );
}
