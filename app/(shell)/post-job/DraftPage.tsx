import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CampusGoose } from "@/components/CampusGoose";
import { draftAccess } from "@/lib/drafts/access";
import { DraftCopy } from "./DraftCopy";
import { DraftEditor } from "./DraftEditor";

export function draftMetadata(path: string): Metadata {
  return {
    title: "Draft a job | Waterloo.app",
    description: "Prepare one employer-sourced draft with your agent and check it privately.",
    robots: { index: false, follow: false },
    alternates: { types: { "text/markdown": path + "?format=md" } },
  };
}

export default async function DraftPage({ path }: { path: string }) {
  const access = await draftAccess();
  const employer = "employers" in access && access.role !== "admin" ? access.employers.map(c => c.name).join(" or ") : null;
  return <main className="mx-auto w-full min-w-0 max-w-3xl px-5 py-7 leading-relaxed sm:px-10 sm:py-10">
    <header className="grid grid-cols-[1fr_33%] items-center gap-x-4">
      <h1 className="font-header text-4xl tracking-tight-04 sm:text-h2">Draft a job</h1>
      <CampusGoose scene="labs" className="w-full" />
    </header>
    <div className="mt-5"><DraftCopy /></div>
    {"employers" in access
      // A session refresh keeps client state. The key drops the draft and inbox when the account or its scope changes.
      ? <DraftEditor key={JSON.stringify([access.account, employer])} employer={employer} />
      : <section className="mt-7 space-y-3 border-t py-6">
          <p className="text-pretty text-sm text-muted-foreground">
            {access.role === "denied"
              ? "We couldn’t match this account to a listed company. Switch to a verified work account for that employer or ask a Waterloo admin."
              : "Use a verified email at your company’s domain."}
          </p>
          <Link href={"/login?next=" + path} prefetch={false}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground">
            {access.role === "denied" ? "Switch account" : "Sign in to check your draft"}<ArrowRight size={16} aria-hidden />
          </Link>
        </section>}
  </main>;
}
