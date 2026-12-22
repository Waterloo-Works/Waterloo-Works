import Link from "next/link";
import { getRegionAlertMap } from "@/app/actions/alerts";
import AlertControl from "@/components/CreateAlertButton";
import { ArrowRight, Rows3, Bell } from "lucide-react";
import { CampusGoose, DirectoryArt, EventsArt, InboxArt, ResourcesArt } from "@/components/CampusGoose";
import { TourSettings } from "./TourSettings";
import { labs } from "@/lib/labs";

export const metadata = { title: "Labs · Waterloo.app" };

const styles = {
  Events: [EventsArt, "from-orange-100/40 dark:from-orange-900/20 hover:border-orange-400"],
  Directory: [DirectoryArt, "from-emerald-100/30 dark:from-emerald-900/20 hover:border-emerald-500"],
  Resources: [ResourcesArt, "from-blue-100/40 dark:from-blue-900/20 hover:border-blue-400"],
  Inbox: [InboxArt, "from-violet-100/40 dark:from-violet-900/20 hover:border-violet-400"],
} as const;

export default async function Labs() {
  const alerts = await getRegionAlertMap();
  return <section className="mx-auto max-w-[52rem] px-4 py-6 sm:px-10 sm:py-10 lg:py-16">
    <header className="mb-6 grid grid-cols-[1fr_45%] items-center gap-y-3 sm:grid-cols-[1fr_37%] sm:gap-x-5">
      <h1 className="col-start-1 row-start-1 self-center font-header text-h2 tracking-tight-04 sm:self-end">Labs</h1>
      <p className="col-span-2 max-w-sm leading-relaxed text-muted-foreground sm:col-span-1 sm:col-start-1 sm:row-start-2 sm:self-start sm:text-[15px]">
        Explore early versions of tools for Waterloo students and alumni. Things may change as we build.
      </p>
      <div className="relative col-start-2 row-start-1 sm:row-[1/3]">
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] bg-[size:17px_17px] opacity-10 [mask-image:radial-gradient(ellipse,black,transparent_75%)]"/>
        <CampusGoose scene="labs" className="relative w-full"/>
      </div>
    </header>
    <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
      {labs.map(({title, href, description}) => {
        const [Art, tint] = styles[title];
        return <Link key={href} href={href} className={`group relative flex items-center gap-4 rounded-2xl border bg-card bg-gradient-to-br to-transparent px-4 py-5 pr-8 transition-all motion-safe:hover:-translate-y-0.5 sm:flex-col sm:items-start sm:gap-2 sm:px-6 ${tint}`}>
          <Art className="w-14 shrink-0 sm:mb-1 sm:w-[76px]"/>
          <ArrowRight aria-hidden className="absolute right-3 top-5 size-[18px] text-muted-foreground transition-transform group-hover:translate-x-0.5 sm:right-5"/>
          <div>
            <h2 className="font-header text-2xl tracking-tight-02">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
          </div>
        </Link>;
      })}
    </div>
    <Link href="/labs/board" className="mt-3 flex items-center gap-4 rounded-2xl border bg-card bg-gradient-to-r from-amber-100/40 px-5 py-4 transition-colors hover:border-sidebar-primary sm:mt-4 sm:px-6 dark:from-amber-950/30">
      <Rows3 className="size-7 shrink-0 text-sidebar-primary" aria-hidden />
      <div>
        <h2 className="font-header text-2xl tracking-tight-02">Board</h2>
        <p className="mt-1 text-sm text-muted-foreground">Compare openings in a compact list with the same jobs and bookmarks.</p>
      </div>
      <ArrowRight aria-hidden className="ml-auto size-[18px] shrink-0 text-muted-foreground" />
    </Link>
    <section id="alerts" aria-labelledby="alerts-title" className="mt-3 flex scroll-mt-20 flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border bg-card px-5 py-4 sm:mt-4 sm:px-6">
      <Bell className="size-7 shrink-0 text-sidebar-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 id="alerts-title" className="font-header text-2xl tracking-tight-02">Job alerts</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Get new openings in your <Link className="underline underline-offset-2" href="/inbox">Inbox</Link>.
        </p>
      </div>
      <AlertControl region="ALL" initialActive={alerts.get("ALL") ?? false} />
    </section>
    <TourSettings />
  </section>;
}
