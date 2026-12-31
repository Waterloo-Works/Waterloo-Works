import Link from "next/link";
import HeaderMinimal from "@/components/HeaderMinimal";

export const metadata = { title: "Not Found" };
export const dynamic = "force-dynamic";

export default function NotFound() {
  return (
    <div className="min-h-svh bg-background">
      <HeaderMinimal />
      <main className="mx-auto max-w-3xl px-6 py-20 text-center">
        <h2 className="font-header text-h2 tracking-tight-04 leading-heading text-foreground">Page not found</h2>
        <div className="mt-8 flex items-center justify-center gap-3">
          <Link
            href="/explore"
            className="rounded-full bg-primary px-5 py-2.5 text-primary-foreground hover:bg-primary/90"
          >
            Explore jobs
          </Link>
          <Link
            href="/"
            className="rounded-full border border-border bg-card px-5 py-2.5 text-foreground hover:bg-muted"
          >
            Home
          </Link>
        </div>
      </main>
    </div>
  );
}
