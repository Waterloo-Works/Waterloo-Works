import Image from "next/image";
import { getBookmarkedJobIds } from "@/app/actions/bookmarks";
import { getJobs } from "@/app/actions/jobs";
import { BoardHeader } from "@/components/BoardHeader";
import { QuickTour } from "@/components/TourGate";
import { createClient } from "@/utils/supabase/server";
import { BoardList } from "./BoardList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Job board · Waterloo.app" };

export default async function Board({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const read = (key: string) => typeof params[key] === "string" ? params[key] : "";
  const supabase = await createClient();
  const [jobs, saved, {data: {user}}] = await Promise.all([
    getJobs().catch(() => null), getBookmarkedJobIds(), supabase.auth.getUser(),
  ]);
  return <div className="shell-layout min-h-svh">
    <BoardHeader signedIn={!!user} />
    <main>
      <div className="relative isolate bg-[#fbf4e7] dark:bg-card">
        <div className="absolute inset-y-0 right-0 -z-10 w-[65%] [mask-image:linear-gradient(to_right,transparent,black_55%)] sm:w-[54%]">
          <Image fill src="/hero.png" data-glisse-backdrop="" priority unoptimized alt=""
            className="object-cover object-[right_14%] dark:opacity-60" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent"/>
        </div>
        <div className="absolute inset-x-0 bottom-0 -z-10 h-10 bg-gradient-to-t from-background to-transparent"/>
        <div className="mx-auto max-w-[1360px] px-4 py-6 md:px-8 md:py-8">
          <h1 className="mb-3 font-header text-4xl tracking-tight-04 sm:text-5xl">Find a role</h1>
          <QuickTour>Quick tour</QuickTour>
        </div>
      </div>
      {jobs ? <BoardList jobs={jobs.map(({id,position,company,companyImageUrl,location,employmentType,createdAt,tags}) => ({
        id,position,company,companyImageUrl,location,employmentType,createdAt,tags,
      }))} saved={saved} initial={{q: read("q"), city: read("city"), type: read("type")}}/> : <p role="alert" className="p-6">Jobs couldn’t load. Refresh to try again.</p>}
    </main>
  </div>;
}
