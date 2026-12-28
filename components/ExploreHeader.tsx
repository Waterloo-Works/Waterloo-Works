import Image from "next/image";
import Link from "next/link";
import { Sparkles } from "lucide-react";

// Shared by the Explore page and its loading view, so the banner is already in place while jobs load.
export default function ExploreHeader() {
  return (
    <header className="relative isolate flex min-h-[150px] flex-col items-start justify-center gap-4 overflow-hidden rounded-2xl border px-5 py-5 md:min-h-[clamp(160px,20vh,226px)] md:px-8">
      <div aria-hidden data-glisse-backdrop="" className="pointer-events-none absolute inset-0 -z-10">
        <Image src="/hero.png" unoptimized alt="" fill priority className="object-cover object-[center_30%]" />
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/90 via-[27%] to-transparent to-[90%] md:to-[66%]" />
        <div className="absolute inset-0 hidden bg-background/30 dark:block" />
      </div>
      <h1 className="font-header text-4xl tracking-tight-04 md:text-h2">Explore</h1>
      <Link href="/agents?connect=ai" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90">
        <Sparkles size={16} aria-hidden/> Connect your AI
      </Link>
    </header>
  );
}
