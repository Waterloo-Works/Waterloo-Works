import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { CampusBackdrop } from "@/components/CampusBackdrop";
import { WelcomeHeader } from "@/components/WelcomeHeader";

export default async function Home() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/explore");

  return <div className="relative isolate flex min-h-svh flex-col">
    <CampusBackdrop />
    <WelcomeHeader />
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 pb-8 pt-[calc(37svh-5rem)] text-center sm:px-10 md:py-12 md:text-left">
      <h1 className="font-header text-5xl leading-heading tracking-tight-04 sm:text-6xl lg:text-7xl">
        we help our<br/>friends get<br className="hidden md:block"/> hired <span className="whitespace-nowrap italic text-[#8a4525] dark:text-[#ffd49b]">&gt;:)</span>
      </h1>
      <p className="mx-auto mt-5 max-w-sm text-pretty text-base leading-relaxed text-foreground/85 md:mx-0 md:max-w-[36%] lg:text-lg">
        Find internships, co-ops and full-time jobs shared by the Waterloo community.
      </p>
      <Link
        href="/job-search"
        className="mt-7 inline-flex min-h-12 items-center self-center rounded-full bg-primary px-6 py-3.5 font-medium text-primary-foreground transition-opacity hover:opacity-90 md:self-start"
      >
        Explore jobs
      </Link>
    </main>
    <footer className="mx-auto flex w-full max-w-6xl flex-wrap justify-center gap-x-5 gap-y-1 px-5 py-5 text-sm text-foreground/85 sm:px-10 md:justify-start [&_a:hover]:underline [&_a]:py-2">
      <Link href="/companies">Companies</Link><Link href="/post-job">Post a job</Link>
      <a href="https://github.com/Waterloo-Works">GitHub</a><a href="https://discord.gg/mCQxDnKtNu">Discord</a>
      <Link href="/privacy" className="md:ml-auto">Privacy</Link><Link href="/terms">Terms</Link>
    </footer>
  </div>;
}
