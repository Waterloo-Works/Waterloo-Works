import { atLocation, queryMatches } from "../search/directory.ts";
import { classify, roles } from "../search/rolePresets.ts";

// Archive date is the Pacific calendar date. The server has no viewer zone, and the approved
// takedown date is December 29, 2026 in America/Los_Angeles.
const archiveDate = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles",
});

export const PUBLIC_STATUS = "APPROVED";
export const RECENT_DECISION_STATUSES = ["APPROVED", "REJECTED"] as const;

export const TAKEDOWN_TIMESTAMP = "2026-12-30 05:09:05.541";
export const MECKA_COMPANY = "Mecka AI";
export const EXCLUDED_TITLE = "Mechanical Engineer";
export const ORIGINAL_REJECTION = "Mecka AI's application link says \"Job not found\".";
export const CLOSURE_EVIDENCE = "Ashby showed \"Job not found\" on the application page.";

export const MECKA_TARGETS = [
  {
    id: "mecka-20c9c82d-6e5b-48bd-9883-4c14338bddbf",
    ashbyId: "20c9c82d-6e5b-48bd-9883-4c14338bddbf",
    title: "IT Manager",
    createdAt: "2026-12-01 02:02:55.417",
  },
  {
    id: "mecka-49a29226-4dc9-488e-8b50-ff8136f634d2",
    ashbyId: "49a29226-4dc9-488e-8b50-ff8136f634d2",
    title: "Electronics Engineer",
    createdAt: "2026-10-07 16:49:14.370",
  },
] as const;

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
  if (typeof input.confirmation !== "string" || input.confirmation !== input.position) {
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

export function canCreateBookmark(status: string | null | undefined) {
  return status === "APPROVED";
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
  companyImageUrl: string | null;
  archivedAt: string;
  label: string;
};

type PrivateBookmark = {
  bookmarkUserId: string;
  bookmarkedAt: Date;
  archivedAt: Date | null;
  status: string;
  job: {
    id: string;
    position: string;
    company: string;
    location: string;
    companyImageUrl: string | null;
  };
};

// A bookmark created at or after the archive is a new save, which must not reveal the listing.
export function privateArchiveSummary(row: PrivateBookmark, viewerId: string): ArchiveSummary | null {
  if (row.bookmarkUserId !== viewerId) return null;
  if (row.status !== "ARCHIVED" || !row.archivedAt) return null;
  if (row.bookmarkedAt >= row.archivedAt) return null;
  return {
    id: row.job.id,
    position: row.job.position,
    company: row.job.company,
    location: row.job.location,
    companyImageUrl: row.job.companyImageUrl,
    archivedAt: row.archivedAt.toISOString(),
    label: archiveLabel(row.archivedAt),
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

export {
  applicationUrls, closureIsDirect, conversionSql, planConversion, prepareConversion, rollbackSql,
} from "./archiveConversion.ts";
export type { ClosureReading, ConversionInput, ConversionRow, ConversionVersions, PlannedConversion } from "./archiveConversion.ts";

export function savedListShape(approved: number, archived: number) {
  return {
    showApproved: approved > 0,
    showArchived: archived > 0,
    showEmpty: approved === 0 && archived === 0,
  };
}

export function matchingArchives(rows: ArchiveSummary[], search: {
  q: string;
  loc: ReadonlySet<string>;
  type: ReadonlySet<string>;
  tags: ReadonlySet<string>;
  focus: ReadonlySet<string>;
  shortlist: readonly string[] | null;
}) {
  const allowed = search.shortlist ? new Set(search.shortlist) : null;
  return rows.filter(row => {
    if (allowed && !allowed.has(row.id)) return false;
    if (search.type.size || search.tags.size) return false;
    if (search.loc.size && ![...search.loc].some(token => atLocation({ location: row.location, tags: [] }, token))) return false;
    if (search.focus.size) {
      const matches = classify({ position: row.position, tags: [] });
      if (!roles.some(role => search.focus.has(role) && matches[role])) return false;
    }
    const text = [row.position, row.company, row.location].join(" ").toLowerCase();
    return queryMatches({ location: row.location, tags: [] }, text, search.q);
  });
}
