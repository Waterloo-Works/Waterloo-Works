import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";
import { CampusGoose } from "@/components/CampusGoose";
import { WelcomeHeader } from "@/components/WelcomeHeader";

export default async function Home() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/explore");
  const count = await prisma.job.count({ where: { status: "APPROVED" } }).catch(() => null);
  return <div className="flex min-h-svh flex-col">
    <WelcomeHeader />
    <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-6 px-6 pb-10 pt-6 text-center sm:px-10 md:grid-cols-2 md:gap-10 md:py-24 md:text-left">
      <div className="order-last md:order-first">
        <h1 className="font-header text-5xl leading-heading tracking-tight-04 sm:text-6xl lg:text-7xl">
          we help our<br/>friends get<br className="hidden md:block"/> hired <span className="whitespace-nowrap italic text-[#a55831] dark:text-[#ebaf7a]">&gt;:)</span>
        </h1>
        <p className="mx-auto mt-5 max-w-sm text-pretty text-base leading-relaxed text-muted-foreground md:mx-0 sm:text-lg">
          Find internships, co-ops and full-time jobs shared by the Waterloo community.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-5 md:justify-start">
          <Link href="/job-search" className="inline-flex items-center gap-3 rounded-full bg-primary px-6 py-3.5 font-medium text-primary-foreground transition hover:opacity-90">
            {count ? `Browse ${count} ${count === 1 ? "job" : "jobs"}` : "Browse jobs"} <ArrowRight size={19} />
          </Link>
          <Link className="border-b border-current py-1 text-sm" href="/explore">Explore picks</Link>
        </div>
      </div>
      <div className="relative mx-auto w-full max-w-xs self-end md:max-w-none md:self-center">
        <div aria-hidden className="absolute -inset-y-1/4 inset-x-0 bg-[radial-gradient(ellipse_at_center,#ffda8a55,transparent_68%)] dark:opacity-50"/>
        <div aria-hidden className="absolute -inset-y-1/4 inset-x-0 bg-[linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] bg-[size:26px_26px] opacity-10 [mask-image:radial-gradient(ellipse,black,transparent_73%)]"/>
        <CampusGoose scene="home" className="relative w-full"/>
      </div>
    </main>
    <footer className="mx-auto flex w-full max-w-6xl flex-wrap justify-center gap-x-6 gap-y-3 px-5 py-6 text-sm text-muted-foreground sm:px-10 md:justify-start [&_a:hover]:underline">
      <Link href="/companies">Companies</Link><Link href="/post-job">Post a job</Link>
      <a href="https://github.com/Waterloo-Works">GitHub</a><a href="https://discord.gg/mCQxDnKtNu">Discord</a>
      <Link href="/privacy" className="md:ml-auto">Privacy</Link><Link href="/terms">Terms</Link>
    </footer>
  </div>;
}
