// Archive date is the Pacific calendar date. The server has no viewer zone, and the approved
// takedown date is December 29, 2026 in America/Los_Angeles.
const archiveDate = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles",
});

const checkTime = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: "America/Los_Angeles", timeZoneName: "short",
});

export const PUBLIC_STATUS = "APPROVED";
export const RECENT_DECISION_STATUSES = ["APPROVED", "REJECTED"] as const;

export type ArchiveDecisionInput = {
  preview: boolean;
  signedIn: boolean;
  isAdmin: boolean;
  status: string;
  position: string;
  revision: string;
  currentRevision: string;
  evidence: unknown;
  confirmation: unknown;
};

export const publicJobFilter = { status: PUBLIC_STATUS } as const;

export function showArchivedLink(count: number) {
  return count > 0;
}

export function formatArchiveDate(value: Date) {
  return archiveDate.format(value);
}

export function formatCheckTime(value: Date) {
  return checkTime.format(value);
}

export function archiveLabel(value: Date) {
  return "Archived " + formatArchiveDate(value);
}

export function decideArchive(input: ArchiveDecisionInput):
  { ok: true } | { ok: false; error: string } {
  if (input.preview) return { ok: false, error: "Job changes are disabled on preview." };
  if (!input.signedIn) return { ok: false, error: "Sign in to archive a job." };
  if (!input.isAdmin) return { ok: false, error: "You must be an admin to archive jobs." };
  if (input.status !== "APPROVED") return { ok: false, error: "Only a published job can be archived." };
  if (!input.revision || input.revision !== input.currentRevision || Number.isNaN(Date.parse(input.revision))) {
    return { ok: false, error: "This listing changed. Reload it." };
  }
  if (!input.position || typeof input.confirmation !== "string" || input.confirmation !== input.position) {
    return { ok: false, error: "Confirm this role is closed." };
  }
  if (typeof input.evidence !== "string" || input.evidence.length < 12 || input.evidence.length > 2000) {
    return { ok: false, error: "Add what showed it was closed." };
  }
  if (input.evidence.trim().length < 12) return { ok: false, error: "Add what showed it was closed." };
  return { ok: true };
}

export function archiveWrite(evidence: string, at: Date) {
  return {
    status: "ARCHIVED" as const,
    archivedAt: at,
    archiveReason: evidence.trim(),
    rejectionReason: null,
    reviewedBy: null,
  };
}

export function archiveUpdate(jobId: string, revision: string, evidence: string, at: Date) {
  return {
    where: { id: jobId, status: "APPROVED" as const, updatedAt: new Date(revision) },
    data: archiveWrite(evidence, at),
  };
}

export function canCreateBookmark(status: string | null | undefined) {
  return status === "APPROVED";
}

export function bookmarkRemoval(userId: string, jobId: unknown): { userId: string; jobId: string } | null {
  if (typeof jobId !== "string" || jobId.length === 0 || jobId.length > 255) return null;
  return { userId, jobId };
}

export function hideArchiveReason<T extends { archiveReason?: string | null }>(job: T) {
  const { archiveReason: _reason, ...rest } = job;
  return rest;
}

export type ArchiveSummary = {
  id: string;
  position: string;
  company: string;
  location: string;
  employmentType: string;
  tags: string[];
  companyImageUrl: string | null;
  archivedAt: string;
  label: string;
};

export function omitArchived<T extends { id: string }>(open: T[], archived: { id: string }[]) {
  if (!archived.length) return open;
  const hidden = new Set(archived.map(job => job.id));
  return open.filter(job => !hidden.has(job.id));
}

type SavedArchiveJob = {
  id: string;
  position: string;
  company: string;
  location: string;
  employmentType: string;
  tags: string[];
  archivedAt: Date | null;
  contactUrl?: string | null;
  archiveReason?: string | null;
  companyUrl?: string | null;
  rejectionReason?: string | null;
};

// The date check stays in the query. A later filter would already have read the listing,
// and that read is what a late bookmark must never receive.
export const priorArchiveSelect = `
  SELECT j.id, j.position, j.company, j."companyUrl", j.location,
         j."employmentType"::text AS "employmentType", j.tags,
         j."archivedAt", b."createdAt" AS "bookmarkedAt"
  FROM public."Job" j
  INNER JOIN public."Bookmark" b ON b."jobId" = j.id
  WHERE b."userId" = $1
    AND j.status = 'ARCHIVED'::"JobStatus"
    AND j."archivedAt" IS NOT NULL
    AND b."createdAt" < j."archivedAt"
`;

export function privateArchiveSummary(row: {
  bookmarkedAt: Date;
  job: SavedArchiveJob;
  companyImageUrl: string | null;
}): ArchiveSummary | null {
  if (!row.job.archivedAt || row.bookmarkedAt >= row.job.archivedAt) return null;
  return {
    id: row.job.id,
    position: row.job.position,
    company: row.job.company,
    location: row.job.location,
    employmentType: row.job.employmentType,
    tags: row.job.tags,
    companyImageUrl: row.companyImageUrl,
    archivedAt: row.job.archivedAt.toISOString(),
    label: archiveLabel(row.job.archivedAt),
  };
}

export type AdminArchiveRow = {
  id: string;
  position: string;
  company: string;
  status: string;
  archivedAt: Date | null;
  archiveReason: string | null;
};

export function adminArchiveRows<T extends AdminArchiveRow>(rows: T[]) {
  return rows
    .filter(row => row.status === "ARCHIVED" && row.archivedAt && row.archiveReason?.trim())
    .sort((a, b) => b.archivedAt!.getTime() - a.archivedAt!.getTime() || (a.id < b.id ? 1 : -1));
}

export function posterListing(job: {
  status: string;
  reviewerName: string | null;
  rejectionReason: string | null;
  contactUrl: string | null;
}) {
  if (job.status === "ARCHIVED") {
    return { label: "Archived", reviewer: null, rejectionReason: null, contactUrl: null, showContact: false };
  }
  if (job.status === "REJECTED") {
    return {
      label: "Rejected",
      reviewer: job.reviewerName,
      rejectionReason: job.rejectionReason,
      contactUrl: job.contactUrl,
      showContact: true,
    };
  }
  const label = job.status === "APPROVED" ? "Approved" : "In review";
  return {
    label,
    reviewer: job.status === "PENDING" ? null : job.reviewerName,
    rejectionReason: null,
    contactUrl: job.contactUrl,
    showContact: true,
  };
}

export function savedListShape(approved: number, archived: number) {
  return {
    showApproved: approved > 0,
    showArchived: archived > 0,
    showEmpty: approved === 0 && archived === 0,
  };
}

