import Link from "next/link";
import { Terminal } from "lucide-react";
import { prisma } from "@/utils/prisma";
import { viewer } from "@/lib/directory/server";
import { TokenControl } from "./TokenControl";

export const dynamic = "force-dynamic";
export const metadata = { title: "For agents | Waterloo.app" };

export default async function Agents() {
  const userId = await viewer();
  const token = userId ? await prisma.listingToken.findUnique({ where: { userId }, select: { expires: true } }) : null;
  const active = !!token && token.expires.getTime() > Date.now();
  return <div className="mx-auto w-full min-w-0 max-w-3xl px-6 py-12 leading-relaxed">
    <Terminal size={24} className="mb-4" />
    <h1 className="font-header text-4xl sm:text-5xl tracking-tight">For agents</h1>
    <p className="mt-4 text-muted-foreground">Search approved jobs and public directory cards without a key. Give your agent a limited token only when you want it to submit a job.</p>
    <a href="/mcp" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90">
      Connect your AI app
    </a>
    <div className="flex gap-5 mt-4 text-sm underline">
      <a href="/llms.txt">Agent instructions</a><a href="/openapi.json">OpenAPI schema</a>
    </div>
    <section className="mt-9 space-y-4 border-t pt-6">
      <h2 className="font-header text-2xl">Search</h2>
      <p>Try <a className="underline" href="/api/v1/jobs?type=INTERNSHIP">internships</a> or <a className="underline" href="/api/v1/people?q=robotics">people working in robotics</a>.</p>
      <pre className="rounded-xl bg-card p-4 border max-w-full overflow-x-auto text-sm"><code>{`curl 'https://waterloo.app/api/v1/jobs?q=robotics&location=Toronto'
curl 'https://waterloo.app/api/v1/people?q=engineering'`}</code></pre>
    </section>
    <section className="mt-9 space-y-4 border-t pt-6">
      <h2 className="font-header text-2xl">Submit a job</h2>
      <p>Use an official, current job posting. Validate the JSON first. The following example is a dry run and saves nothing.</p>
      <pre className="rounded-xl bg-card border p-4 max-w-full overflow-x-auto text-sm"><code>{`curl 'https://waterloo.app/api/v1/jobs?dryRun=true' \\
  -H 'Content-Type: application/json' \\
  -d '{
    "company": "Example",
    "position": "Software intern",
    "location": "Toronto",
    "employmentType": "INTERNSHIP",
    "applyUrl": "https://example.com/jobs/123"
  }'`}</code></pre>
      <p>To submit, remove <code>?dryRun=true</code> and add <code className="break-all">-H &quot;Authorization: Bearer $WATERLOO_TOKEN&quot;</code>. Submissions go to a reviewer. Track them in <Link className="underline" href="/my-jobs">My job submissions</Link>.</p>
      <div className="rounded-2xl border bg-card p-5 text-sm">
        <h3 className="font-semibold text-base mb-2">Submission token</h3>
        <p>Valid for 30 days, up to 60 submissions per hour. This token cannot publish jobs or access private profiles. Keep it out of prompts and source control.</p>
        {userId ? <TokenControl active={active}/> : <Link className="mt-4 inline-block underline" href="/login?next=/agents">Sign in to create a token →</Link>}
      </div>
    </section>
  </div>;
}
