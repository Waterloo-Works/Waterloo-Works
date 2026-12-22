import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { CampusGoose } from "@/components/CampusGoose";
import { prisma } from "@/utils/prisma";
import { viewer } from "@/lib/directory/server";
import { guideCommand, jobCommand, peopleCommand, validateCommand } from "@/lib/agentGuide";
import { endpoint } from "@/lib/mcp/config";
import { TokenControl } from "./TokenControl";
import { CopyLine } from "./CopyLine";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "For agents | Waterloo.app",
  alternates: { types: { "text/markdown": "/agents.md" } },
};

export default async function Agents() {
  const userId = await viewer();
  const token = userId ? await prisma.listingToken.findUnique({ where: { userId }, select: { expires: true } }) : null;
  const active = !!token && token.expires.getTime() > Date.now();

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
      <a className="inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4" href="/mcp">
        Setup by app <ArrowUpRight size={15} aria-hidden />
      </a>
    </section>
    <section className="space-y-3 border-t py-5">
      <h2 className="font-header text-2xl tracking-tight-02">Get the Markdown guide</h2>
      <p className="text-sm text-muted-foreground">Run this command to get the endpoints, filters and examples as Markdown.</p>
      <CopyLine value={guideCommand} label="curl command"/>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium underline underline-offset-4">
        <a href="/agents.md">View Markdown</a><a href="/openapi.json">OpenAPI schema</a><a href="/llms.txt">llms.txt</a>
      </div>
    </section>
    <details className="group border-t pb-1">
      <summary className="flex cursor-pointer list-none items-center justify-between py-4 font-header text-xl">
        Search jobs and people <ChevronDown size={18} aria-hidden className="group-open:rotate-180" />
      </summary>
      <p className="text-sm text-muted-foreground">Search approved jobs and opt-in directory cards without a token.</p>
      <pre className="my-4 max-w-full overflow-x-auto rounded-xl border bg-card p-4 text-sm"><code>{jobCommand + "\n" + peopleCommand}</code></pre>
      <p className="mb-4 text-sm">Try <a className="underline" href="/api/v1/jobs?type=INTERNSHIP">internships</a> or <a className="underline" href="/api/v1/people?q=robotics">people working in robotics</a>.</p>
    </details>
    <details id="submit" className="group scroll-mt-20 border-y pb-1">
      <summary className="flex cursor-pointer list-none items-center justify-between py-4 font-header text-xl">
        Submit a job for review <ChevronDown size={18} aria-hidden className="group-open:rotate-180"/>
      </summary>
      <div className="mb-5 space-y-4 text-sm">
        <p>Use the employer’s current job posting. This dry run checks your JSON without saving anything.</p>
        <pre className="max-w-full overflow-x-auto rounded-xl border bg-card p-4"><code>{validateCommand}</code></pre>
        <p>To submit, remove <code>?dryRun=true</code> and add <code className="break-all">-H &quot;Authorization: Bearer $WATERLOO_TOKEN&quot;</code>.
          Track the review in <Link className="underline" href="/my-jobs">My job submissions</Link>.</p>
        <div className="rounded-2xl border bg-card p-5">
          <h3 className="mb-2 font-semibold">Submission token</h3>
          <p>Valid for 30 days, up to 60 submissions per hour. This token cannot publish jobs or access private profiles. Keep it out of prompts and source control.</p>
          {userId ? <TokenControl active={active}/> : <Link className="mt-4 inline-block underline" href="/login?next=/agents">Sign in to create a token</Link>}
        </div>
      </div>
    </details>
  </div>;
}
