import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { CampusGoose } from "@/components/CampusGoose";
import { guideCommand } from "@/lib/agentGuide";
import { draftURL } from "@/lib/drafts/config";
import { endpoint } from "@/lib/mcp/config";
import { CopyLine } from "./CopyLine";
import { GuideCopy } from "./GuideCopy";
import { Providers } from "./Providers";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "For agents | Waterloo.app",
  alternates: { types: { "text/markdown": "/agents.md" } },
};

const link = "inline-flex min-h-10 items-center gap-1 underline underline-offset-4 transition-colors hover:text-muted-foreground";

export default async function Agents() {
  const preview = process.env.NEXT_PUBLIC_IS_PREVIEW === "1";
  return <div className="mx-auto w-full min-w-0 max-w-3xl px-5 py-6 leading-relaxed sm:px-10 sm:py-10">
    <header className="mb-6 grid grid-cols-[1fr_35%] items-center gap-x-4">
      <h1 className="self-center font-header text-4xl tracking-tight-04 sm:text-h2">For agents</h1>
      <CampusGoose scene="search" className="w-full" />
    </header>
    <CopyLine value={endpoint} label="Waterloo MCP URL" />
    <div className="mt-3"><Providers /></div>
    <details className="group mt-1 text-sm">
      <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground">
        Privacy <ChevronDown size={15} aria-hidden className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-1 space-y-2 border-l-2 pl-4 text-muted-foreground">
        <p>Use only public filters and job IDs. Keep your résumé, contact details and passwords out of tool requests. Waterloo can’t read your profile or apply for you.</p>
        <p>The server processes requests in memory. Cloudflare handles network traffic. Rate limits use a hash of the connecting IP in 60-second windows. Waterloo caches public listings for one minute. Job links use the same referral label for everyone.</p>
        <p>See the <a className="underline underline-offset-4" href="https://waterloo.app/privacy?ref=waterloo.app">privacy policy</a>.</p>
      </div>
    </details>
    <div className="mt-3 flex flex-wrap items-center gap-x-6 text-sm font-medium">
      <span className="inline-flex flex-wrap items-center">
        <a className={link} href="/agents.md">Agent guide</a>
        <GuideCopy value={guideCommand} />
      </span>
      {!preview && <Link className={link} href="/agents/api">Developer API</Link>}
      <a className={link} href={draftURL() + "?ref=waterloo.app"}>Draft a job <ArrowUpRight size={15} aria-hidden /></a>
    </div>
  </div>;
}
