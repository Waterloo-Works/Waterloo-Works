import Link from "next/link";
import { ArrowUpRight, ChevronDown, ShieldCheck } from "lucide-react";
import { CampusGoose } from "@/components/CampusGoose";
import { guideCommand } from "@/lib/agentGuide";
import { endpoint } from "@/lib/mcp/config";
import { Providers } from "./Providers";
import { CopyLine } from "./CopyLine";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "For agents | Waterloo.app",
  alternates: { types: { "text/markdown": "/agents.md" } },
};

const section = "space-y-3 border-t py-6";
const heading = "font-header text-2xl tracking-tight-02";
const lead = "text-sm text-muted-foreground";
const link = "inline-flex min-h-10 items-center gap-1 underline underline-offset-4 transition-colors hover:text-muted-foreground";

export default async function Agents() {
  const preview = process.env.NEXT_PUBLIC_IS_PREVIEW === "1";
  return <div className="mx-auto w-full min-w-0 max-w-3xl px-5 py-6 leading-relaxed sm:px-10 sm:py-10">
    <header className="mb-6 grid grid-cols-[1fr_35%] items-center gap-x-4 gap-y-2">
      <h1 className="self-center font-header text-4xl tracking-tight-04 sm:self-end sm:text-h2">For agents</h1>
      <p className="col-span-2 text-pretty text-muted-foreground sm:col-span-1 sm:col-start-1 sm:row-start-2 sm:self-start">
        Find Waterloo jobs in your AI app or give a coding agent the API guide.
      </p>
      <CampusGoose scene="search" className="col-start-2 row-start-1 w-full sm:row-span-2"/>
    </header>
    <section className={section}>
      <h2 className={heading}>Connect your AI app</h2>
      <p className={lead}>No Waterloo login or API key required.</p>
      <CopyLine value={endpoint} label="Waterloo MCP URL"/>
      <Providers />
      <details className="group text-sm">
        <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground">
          <ShieldCheck size={15} aria-hidden /> Privacy <ChevronDown size={15} aria-hidden className="transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-1 space-y-2 border-l-2 pl-4 text-muted-foreground">
          <p>Use only public filters and job IDs. Keep your résumé, contact details and passwords out of tool requests. Waterloo can’t read your profile or apply for you.</p>
          <p>The server processes requests in memory. Cloudflare handles network traffic. Rate limits use a hash of the connecting IP in 60-second windows. Waterloo caches public listings for one minute. Job links use the same referral label for everyone.</p>
          <p>See the <a className="underline underline-offset-4" href="https://waterloo.app/privacy?ref=waterloo.app">privacy policy</a>.</p>
        </div>
      </details>
    </section>
    <section className={section}>
      <h2 className={heading}>Give a coding agent the guide</h2>
      <p className={lead}>One link covers search filters, the API and job drafts.</p>
      <CopyLine value={guideCommand} label="agent guide link"/>
      <div className="flex flex-wrap items-center gap-x-6 text-sm font-medium">
        <a className={link} href="/agents.md">View guide</a>
        {!preview && <Link className={link} href="/agents/api">Developer API <ArrowUpRight size={15} aria-hidden /></Link>}
        <a className={link} href="https://preview.waterloo.app/post-job?ref=waterloo.app">Draft a job <ArrowUpRight size={15} aria-hidden /></a>
      </div>
    </section>
  </div>;
}
