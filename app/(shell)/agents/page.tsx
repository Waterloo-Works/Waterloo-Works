import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { CampusGoose } from "@/components/CampusGoose";
import { guideCommand, jobCommand, peopleCommand } from "@/lib/agentGuide";
import { endpoint } from "@/lib/mcp/config";
import { TestServer } from "./TestServer";
import { CopyLine } from "./CopyLine";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "For agents | Waterloo.app",
  alternates: { types: { "text/markdown": "/agents.md" } },
};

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
    <section className="space-y-3 border-t py-5">
      <h2 className="font-header text-2xl tracking-tight-02">Connect your AI app</h2>
      <p className="text-sm text-muted-foreground">Paste this link into your MCP settings to find and compare public jobs. No sign-in required.</p>
      <CopyLine value={endpoint} label="Waterloo MCP URL"/>
      <div className="flex flex-wrap items-center gap-x-5">
      <a className="inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4" href="https://mcp.waterloo.app/?ref=waterloo.app">
        Setup by app <ArrowUpRight size={15} aria-hidden />
      </a>
      {!preview && <TestServer />}
      </div>
    </section>
    <section className="space-y-3 border-t py-5">
      <h2 className="font-header text-2xl tracking-tight-02">Get the Markdown guide</h2>
      <p className="text-sm text-muted-foreground">Share this link with an agent for search filters, examples and draft instructions.</p>
      <CopyLine value={guideCommand} label="agent guide link"/>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium underline underline-offset-4">
        <a href="/agents.md">View Markdown</a><a href="/openapi.json">OpenAPI schema</a><a href="/llms.txt">llms.txt</a>
      </div>
    </section>
    {!preview && <Link href="/agents/api" className="mb-5 inline-flex items-center gap-2 text-sm underline underline-offset-4">Developer API <ArrowUpRight size={15} aria-hidden /></Link>}
    <details className="group border-t pb-1">
      <summary className="flex cursor-pointer list-none items-center justify-between py-4 font-header text-xl">
        Search jobs and people <ChevronDown size={18} aria-hidden className="group-open:rotate-180" />
      </summary>
      <p className="text-sm text-muted-foreground">Search approved jobs and opt-in directory cards without a token.</p>
      <pre className="my-4 max-w-full overflow-x-auto rounded-xl border bg-card p-4 text-sm"><code>{jobCommand + "\n" + peopleCommand}</code></pre>
      <p className="mb-4 text-sm">Try <a className="underline" href="/api/jobs?type=INTERNSHIP">internships</a> or <a className="underline" href="/api/v1/people?q=robotics">people working in robotics</a>.</p>
    </details>
    <section className="space-y-2 border-t py-5 text-sm">
      <h2 className="font-header text-xl">Draft a job</h2>
      <p>Draft a confirmed role or a general hiring contact. Enter the company email privately in the editor. Nothing is posted.</p>
      <a href="https://preview.waterloo.app/post-job?ref=waterloo.app" className="inline-flex min-h-11 items-center gap-1 underline underline-offset-4">Open draft editor <ArrowUpRight size={15} aria-hidden /></a>
    </section>
  </div>;
}
