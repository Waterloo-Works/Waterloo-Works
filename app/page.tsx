import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { CampusBackdrop } from "@/components/CampusBackdrop";
import { ConnectWaterloo } from "@/components/ConnectWaterloo";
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
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3 md:justify-start">
        <Link
          href="/job-search"
          className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 py-3.5 font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          Explore jobs
        </Link>
        <ConnectWaterloo />
      </div>
    </main>
  </div>;
}
