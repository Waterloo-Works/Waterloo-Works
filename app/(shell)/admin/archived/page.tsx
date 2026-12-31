import Link from "next/link";
import { redirect } from "next/navigation";
import { ArchiveReadRetry } from "@/components/ArchiveReadRetry";
import { ArchivedJobList } from "@/components/admin/ArchivedJobList";
import { archivedJobsForAdmin } from "@/lib/jobs/savedArchive";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Archived jobs | Waterloo.app" };

export default async function ArchivedJobsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { isAdmin: true } });
  if (!account?.isAdmin) redirect("/explore");
  const read = await archivedJobsForAdmin();
  if (read.ok && !read.jobs.length) redirect("/admin");
  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-header text-h3 tracking-tight-02">Archived jobs</h1>
        <Link href="/admin" className="text-sm underline underline-offset-4">Dashboard</Link>
      </div>
      {read.ok ? <ArchivedJobList jobs={read.jobs} /> : <ArchiveReadRetry />}
    </main>
  );
}
