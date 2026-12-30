import { archiveWrite } from "./archive.ts";

// The Worker's schedule reaches Postgres through pg and Admin through Prisma, so both run this one set of statements.
export type Query = <T>(text: string, values: unknown[]) => Promise<T[]>;

// One listing exactly as it was checked. An edit or a new link makes a different version.
export type ListingVersion = { jobId: string; revision: string; sourceUrl: string };
export type ActiveClosure = ListingVersion & { position: string; company: string; reason: string; checkedAt: string };
export type RunCounts = { open: number; closed: number; uncertain: number };

// Times cross as ISO text. A driver that parses a zoneless timestamp reads it in its own zone, and a shifted
// revision would never match its listing again.
const iso = (column: string) => `to_char(${column}, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
const current = `j.id = c."jobId" AND j."updatedAt" = c."listingUpdatedAt" AND j."contactUrl" = c."sourceUrl" AND j.status = 'APPROVED'`;
const version = `c."jobId" = $1 AND c."listingUpdatedAt" = $2::timestamp AND c."sourceUrl" = $3`;

export function approvedListings(query: Query) {
  return query<ListingVersion>(`
    SELECT id AS "jobId", "contactUrl" AS "sourceUrl", ${iso(`"updatedAt"`)} AS revision
    FROM public."Job" WHERE status = 'APPROVED' AND "contactUrl" IS NOT NULL`, []);
}

// One row holds the lease, so its lock settles two runs that start together. A finished date never runs again,
// which also absorbs a schedule event delivered twice.
export async function claimRun(query: Query, run: { date: string; token: string; now: string; leaseUntil: string }) {
  const [claimed] = await query<{ cursor: string }>(`
    INSERT INTO public."JobClosureRun" AS r (id, "runDate", token, "leaseUntil")
    VALUES ('ashby', $1::date, $2, $3::timestamp)
    ON CONFLICT (id) DO UPDATE
      SET "runDate" = excluded."runDate", token = excluded.token, "leaseUntil" = excluded."leaseUntil", "finishedAt" = NULL
      WHERE r."leaseUntil" <= $4::timestamp
        AND (r."runDate" < excluded."runDate" OR (r."runDate" = excluded."runDate" AND r."finishedAt" IS NULL))
    RETURNING cursor`, [run.date, run.token, run.leaseUntil, run.now]);
  return claimed;
}

export async function finishRun(query: Query, run: { token: string; now: string; cursor: string; counts: RunCounts }) {
  await query(`
    UPDATE public."JobClosureRun"
    SET "finishedAt" = $2::timestamp, "leaseUntil" = $2::timestamp, cursor = $3, open = $4, closed = $5, uncertain = $6
    WHERE id = 'ashby' AND token = $1`,
    [run.token, run.now, run.cursor, run.counts.open, run.counts.closed, run.counts.uncertain]);
}

// Reads the listing again as it writes, so an edit made during the check leaves no flag.
export async function flagClosure(query: Query, listing: ListingVersion, reason: string, now: string) {
  await query(`
    INSERT INTO public."JobClosure" AS c ("jobId", "listingUpdatedAt", "sourceUrl", reason, "checkedAt")
    SELECT id, "updatedAt", "contactUrl", $4, $5::timestamp FROM public."Job"
    WHERE id = $1 AND "updatedAt" = $2::timestamp AND "contactUrl" = $3 AND status = 'APPROVED'
    ON CONFLICT ("jobId", "listingUpdatedAt", "sourceUrl") DO UPDATE
      SET reason = excluded.reason, "checkedAt" = excluded."checkedAt"
      WHERE c."dismissedAt" IS NULL`,
    [listing.jobId, listing.revision, listing.sourceUrl, reason, now]);
}

// A dismissal stays, so the same version never alerts twice.
export async function clearClosure(query: Query, listing: ListingVersion) {
  await query(`DELETE FROM public."JobClosure" c WHERE ${version} AND c."dismissedAt" IS NULL`,
    [listing.jobId, listing.revision, listing.sourceUrl]);
}

export function activeClosures(query: Query) {
  return query<ActiveClosure>(`
    SELECT c."jobId", c."sourceUrl", ${iso(`c."listingUpdatedAt"`)} AS revision, c.reason,
      ${iso(`c."checkedAt"`)} AS "checkedAt", j.position, j.company
    FROM public."JobClosure" c JOIN public."Job" j ON ${current}
    WHERE c."dismissedAt" IS NULL
    ORDER BY c."checkedAt" DESC, j.position, j.id`, []);
}

export async function hasActiveClosure(query: Query, listing: ListingVersion) {
  const rows = await query(`
    SELECT 1 FROM public."JobClosure" c JOIN public."Job" j ON ${current}
    WHERE ${version} AND c."dismissedAt" IS NULL`, [listing.jobId, listing.revision, listing.sourceUrl]);
  return rows.length > 0;
}

export async function dismissClosure(query: Query, listing: ListingVersion, now: string) {
  const rows = await query(`
    UPDATE public."JobClosure" AS c SET "dismissedAt" = $4::timestamp
    FROM public."Job" j
    WHERE ${current} AND ${version} AND c."dismissedAt" IS NULL
    RETURNING c."jobId"`, [listing.jobId, listing.revision, listing.sourceUrl, now]);
  return rows.length > 0;
}

export async function archiveClosure(query: Query, listing: ListingVersion, evidence: string, at: Date) {
  const write = archiveWrite(evidence, at);
  const rows = await query(`
    UPDATE public."Job" AS j
    SET status = $4::"JobStatus", "archivedAt" = $5::timestamp, "archiveReason" = $6,
      "rejectionReason" = $7, "reviewedBy" = $8, "updatedAt" = $5::timestamp
    FROM public."JobClosure" c
    WHERE ${current} AND ${version} AND c."dismissedAt" IS NULL
    RETURNING j.id`,
    [listing.jobId, listing.revision, listing.sourceUrl, write.status, at.toISOString(),
      write.archiveReason, write.rejectionReason, write.reviewedBy]);
  return rows.length > 0;
}
