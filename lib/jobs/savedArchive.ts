import { Prisma } from "@prisma/client";
import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";
import { getFaviconUrl } from "@/lib/favicon";
import { companyKey } from "@/lib/company";
import { companyWebsites } from "@/lib/publicListings";
import { adminArchiveRows, priorArchiveSelect, privateArchiveSummary, type ArchiveSummary } from "@/lib/jobs/archive";

export type ArchiveRead<T> = { ok: true; jobs: T[] } | { ok: false };

// The production client forwards $queryRaw only. The shared SQL keeps one $1,
// and Prisma.sql supplies that value, so the date check stays in the query.
function priorArchiveQuery(userId: string) {
  const at = priorArchiveSelect.indexOf("$1");
  if (at < 0 || priorArchiveSelect.includes("$1", at + 2)) {
    throw new Error("prior archive query must take one user parameter");
  }
  return Prisma.sql([
    priorArchiveSelect.slice(0, at),
    priorArchiveSelect.slice(at + 2),
  ] as unknown as TemplateStringsArray, userId);
}

export async function privateArchivedBookmarks(): Promise<ArchiveRead<ArchiveSummary>> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: true, jobs: [] };
  try {
    const [rows, websites] = await Promise.all([
      prisma.$queryRaw<Array<{
        id: string; position: string; company: string; companyUrl: string | null; location: string;
        employmentType: string; tags: string[]; archivedAt: Date; bookmarkedAt: Date;
      }>>(priorArchiveQuery(user.id)),
      companyWebsites(),
    ]);
    const summaries = rows.flatMap(row => {
      const summary = privateArchiveSummary({
        bookmarkedAt: row.bookmarkedAt instanceof Date ? row.bookmarkedAt : new Date(row.bookmarkedAt),
        job: { ...row, archivedAt: row.archivedAt instanceof Date ? row.archivedAt : new Date(row.archivedAt) },
        companyImageUrl: getFaviconUrl(websites.get(companyKey(row.company)) ?? row.companyUrl),
      });
      return summary ? [summary] : [];
    }).sort((a, b) => (a.archivedAt < b.archivedAt ? 1 : -1));
    return { ok: true, jobs: summaries };
  } catch {
    return { ok: false };
  }
}

export async function archivedJobsForAdmin(): Promise<ArchiveRead<{ id: string; position: string; company: string; archivedAt: string; archiveReason: string }>> {
  try {
    const rows = await prisma.job.findMany({
      where: { status: "ARCHIVED" },
      select: { id: true, position: true, company: true, status: true, archivedAt: true, archiveReason: true },
    });
    return {
      ok: true,
      jobs: adminArchiveRows(rows).map(job => ({
        id: job.id,
        position: job.position,
        company: job.company,
        archivedAt: job.archivedAt!.toISOString(),
        archiveReason: job.archiveReason!.trim(),
      })),
    };
  } catch {
    return { ok: false };
  }
}

export async function archivedJobExists(): Promise<{ ok: true; exists: boolean } | { ok: false }> {
  try {
    const rows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM public."Job"
      WHERE status = 'ARCHIVED'
        AND "archivedAt" IS NOT NULL
        AND "archiveReason" IS NOT NULL
        AND length(btrim("archiveReason")) > 0
      LIMIT 1
    `;
    return { ok: true, exists: rows.length > 0 };
  } catch {
    return { ok: false };
  }
}
