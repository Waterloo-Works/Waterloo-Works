import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";
import { getFaviconUrl } from "@/lib/favicon";
import { companyWebsites } from "@/lib/publicListings";
import { adminArchiveRows, privateArchiveSummary, type ArchiveSummary } from "@/lib/jobs/archive";

export async function privateArchivedBookmarks(): Promise<ArchiveSummary[]> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const bookmarks = await prisma.bookmark.findMany({
    where: { userId: user.id },
    select: { jobId: true, createdAt: true },
  });
  if (!bookmarks.length) return [];
  const [jobs, websites] = await Promise.all([
    prisma.job.findMany({
      where: { id: { in: bookmarks.map(row => row.jobId) }, status: "ARCHIVED" },
      select: { id: true, position: true, company: true, companyUrl: true, location: true, archivedAt: true },
    }),
    companyWebsites(),
  ]);
  const savedAt = new Map(bookmarks.map(row => [row.jobId, row.createdAt]));
  return jobs.flatMap(job => {
    const bookmarkedAt = savedAt.get(job.id);
    if (!bookmarkedAt) return [];
    const summary = privateArchiveSummary({
      bookmarkUserId: user.id,
      bookmarkedAt,
      archivedAt: job.archivedAt,
      status: "ARCHIVED",
      job: {
        id: job.id,
        position: job.position,
        company: job.company,
        location: job.location,
        companyImageUrl: getFaviconUrl(websites.get(job.company) ?? job.companyUrl),
      },
    }, user.id);
    return summary ? [summary] : [];
  }).sort((a, b) => (a.archivedAt < b.archivedAt ? 1 : -1));
}

export async function archivedJobsForAdmin() {
  const rows = await prisma.job.findMany({
    where: { status: "ARCHIVED" },
    select: { id: true, position: true, company: true, status: true, archivedAt: true, archiveReason: true },
  });
  return adminArchiveRows(rows).map(job => ({
    id: job.id,
    position: job.position,
    company: job.company,
    archivedAt: job.archivedAt!.toISOString(),
    archiveReason: job.archiveReason!.trim(),
  }));
}
