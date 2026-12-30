import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";
import { getFaviconUrl } from "@/lib/favicon";
import { companyWebsites } from "@/lib/publicListings";
import { adminArchiveRows, privateArchiveSummary, projectSavedArchive, type ArchiveSummary } from "@/lib/jobs/archive";

export type ArchiveRead<T> = { ok: true; jobs: T[] } | { ok: false };

export async function privateArchivedBookmarks(): Promise<ArchiveRead<ArchiveSummary>> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: true, jobs: [] };
  try {
    const bookmarks = await prisma.bookmark.findMany({
      where: { userId: user.id },
      select: { jobId: true, createdAt: true },
    });
    if (!bookmarks.length) return { ok: true, jobs: [] };
    const [jobs, websites] = await Promise.all([
      prisma.job.findMany({
        where: { id: { in: bookmarks.map(row => row.jobId) }, status: "ARCHIVED" },
        select: {
          id: true, position: true, company: true, companyUrl: true, location: true,
          employmentType: true, tags: true, archivedAt: true,
        },
      }),
      companyWebsites(),
    ]);
    const savedAt = new Map(bookmarks.map(row => [row.jobId, row.createdAt]));
    const summaries = jobs.flatMap(job => {
      const bookmarkedAt = savedAt.get(job.id);
      if (!bookmarkedAt) return [];
      const shown = projectSavedArchive(job);
      const summary = privateArchiveSummary({
        bookmarkUserId: user.id,
        bookmarkedAt,
        archivedAt: shown.archivedAt,
        status: "ARCHIVED",
        job: {
          id: shown.id,
          position: shown.position,
          company: shown.company,
          location: shown.location,
          employmentType: shown.employmentType,
          tags: shown.tags,
          companyImageUrl: getFaviconUrl(websites.get(shown.company) ?? shown.companyUrl),
        },
      }, user.id);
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
