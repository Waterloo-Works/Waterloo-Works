import { prisma } from "@/utils/prisma";
import Link from "next/link";
import { ArrowRight, ChevronDown, LockKeyhole } from "lucide-react";
import { CampusGoose } from "@/components/CampusGoose";
import { draftAccess } from "@/lib/drafts/access";
import { DraftCopy } from "./DraftCopy";
import { DraftEditor } from "./DraftEditor";

export default async function DraftPage({ company }: { company?: string }) {
  const access = await draftAccess();
  const record = typeof company === "string" && /^[a-z0-9-]{1,100}$/.test(company)
    ? await prisma.company.findUnique({ where: { slug: company }, select: { name: true, website: true, slug: true } }) : null;
  const initial = record ? JSON.stringify({ kind: "CONTACT", company: record.name, companyUrl: record.website }, null, 2) : "";
  const next = record ? "/login?next=" + encodeURIComponent("/post-job?company=" + record.slug) : "/login?next=/post-job";
  return <main className="mx-auto w-full min-w-0 max-w-3xl px-5 py-7 leading-relaxed sm:px-10 sm:py-10">
    <header className="grid grid-cols-[1fr_33%] items-center gap-x-4 gap-y-2">
      <h1 className="font-header text-4xl tracking-tight-04 sm:self-end sm:text-h2">Draft a job</h1>
      <p className="col-span-2 text-pretty text-muted-foreground sm:col-span-1 sm:col-start-1 sm:row-start-2 sm:self-start">
        {record ? "Draft a hiring contact for " + record.name + " without listing an open role." :
          "Give your AI this link and the role details. No posting? Ask for a general hiring contact instead."}
      </p>
      <CampusGoose scene="labs" className="col-start-2 row-start-1 w-full sm:row-span-2" />
    </header>
    <div className="mt-5"><DraftCopy /></div>
    <div className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
      <LockKeyhole className="mt-0.5 shrink-0" size={15} aria-hidden />
      <p>Draft only. Nothing is published or sent for review.</p>
    </div>
    {"employers" in access
      ? <DraftEditor initial={initial} employer={access.role === "admin" ? null : access.employers.map(c => c.name).join(" or ")} />
      : <section className="mt-7 space-y-3 border-t py-6">
          <h2 className="font-header text-2xl">Check your draft</h2>
          <p className="text-pretty text-sm text-muted-foreground">
            {access.role === "denied"
              ? "We couldn’t match this account to a listed company. Switch to a verified work account for that employer or ask a Waterloo admin."
              : "Sign in with a verified work email matching the company’s website. Waterloo admins can check drafts for any employer."}
          </p>
          <Link href={next} prefetch={false}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground">
            {access.role === "denied" ? "Switch account" : "Sign in with work email"}<ArrowRight size={16} aria-hidden />
          </Link>
        </section>}
    <details className="group mt-3 border-t text-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between py-4 font-medium">
        Instructions for your AI <ChevronDown size={16} aria-hidden className="group-open:rotate-180" />
      </summary>
      <DraftCopy prompt />
      <a className="mt-4 inline-block underline underline-offset-4" href="/post-job?format=md">View Markdown</a>
    </details>
  </main>;
}
