import {
  CLOSURE_EVIDENCE, EXCLUDED_TITLE, MECKA_COMPANY, MECKA_TARGETS, ORIGINAL_REJECTION, TAKEDOWN_TIMESTAMP,
} from "./archive.ts";

export function applicationUrls(ashbyId: string) {
  const base = "https://jobs.ashbyhq.com/mecka.ai/" + ashbyId;
  return [base, base + "?ref=waterloo.app"];
}

export type ClosureReading = {
  url: string;
  body: string | null;
  redirected: boolean;
  error: boolean;
};

export function closureIsDirect(reading: ClosureReading, ashbyId: string) {
  if (reading.error || reading.redirected || reading.body == null) return false;
  if (!applicationUrls(ashbyId).includes(reading.url)) return false;
  return reading.body.includes("Job not found");
}

export type ConversionRow = {
  id: string;
  company: string;
  position: string;
  createdAt: string;
  updatedAt: string;
  contactUrl: string | null;
  status: string;
  reviewedBy: string | null;
  rejectionReason: string | null;
};

export type PlannedConversion = {
  id: string;
  title: string;
  sql: string;
  rollback: string;
};

function sqlString(value: string) {
  return "'" + value.replaceAll("'", "''") + "'";
}

function targetSql(target: typeof MECKA_TARGETS[number], set: string, extraWhere: string) {
  const urls = applicationUrls(target.ashbyId).map(sqlString).join(", ");
  return `UPDATE public."Job" AS j
SET ${set}
WHERE j.id = ${sqlString(target.id)}
  AND j.company = ${sqlString(MECKA_COMPANY)}
  AND j.position = ${sqlString(target.title)}
  AND j."createdAt" = timestamp ${sqlString(target.createdAt)}
  AND j."contactUrl" IN (${urls})
  ${extraWhere}
RETURNING j.id, j.position, j.status, j."archivedAt", j."updatedAt";`;
}

export function conversionSql(target: typeof MECKA_TARGETS[number]) {
  return targetSql(target, `status = 'ARCHIVED',
    "archivedAt" = timestamp ${sqlString(TAKEDOWN_TIMESTAMP)},
    "archiveReason" = ${sqlString(CLOSURE_EVIDENCE)},
    "rejectionReason" = NULL,
    "reviewedBy" = NULL`, `AND j."updatedAt" = timestamp ${sqlString(TAKEDOWN_TIMESTAMP)}
  AND j.status = 'REJECTED'
  AND j."reviewedBy" IS NULL
  AND j."rejectionReason" = ${sqlString(ORIGINAL_REJECTION)}
  AND j."archivedAt" IS NULL
  AND j."archiveReason" IS NULL`);
}

export function rollbackSql(target: typeof MECKA_TARGETS[number]) {
  return targetSql(target, `status = 'REJECTED',
    "rejectionReason" = ${sqlString(ORIGINAL_REJECTION)},
    "reviewedBy" = NULL,
    "archivedAt" = NULL,
    "archiveReason" = NULL`, `AND j.status = 'ARCHIVED'
  AND j."archivedAt" = timestamp ${sqlString(TAKEDOWN_TIMESTAMP)}
  AND j."archiveReason" = ${sqlString(CLOSURE_EVIDENCE)}
  AND j."rejectionReason" IS NULL
  AND j."reviewedBy" IS NULL`);
}

function mismatch(row: ConversionRow, target: typeof MECKA_TARGETS[number]) {
  if (row.position === EXCLUDED_TITLE) return "excluded";
  if (row.company !== MECKA_COMPANY) return "company";
  if (row.position !== target.title) return "title";
  if (row.createdAt !== target.createdAt) return "created";
  if (row.updatedAt !== TAKEDOWN_TIMESTAMP) return "version";
  if (!row.contactUrl || !applicationUrls(target.ashbyId).includes(row.contactUrl)) return "source";
  if (row.status !== "REJECTED") return "status";
  if (row.reviewedBy !== null) return "reviewer";
  if (row.rejectionReason !== ORIGINAL_REJECTION) return "rejection";
  return null;
}

export function planConversion(rows: ConversionRow[], readings: ClosureReading[]) {
  const convert: PlannedConversion[] = [];
  const skipped: { id: string; reason: string }[] = [];
  for (const row of rows) {
    if (!MECKA_TARGETS.some(target => target.id === row.id)) {
      skipped.push({ id: row.id, reason: row.position === EXCLUDED_TITLE ? "excluded" : "not a target" });
    }
  }
  for (const target of MECKA_TARGETS) {
    const row = rows.find(item => item.id === target.id);
    if (!row) {
      skipped.push({ id: target.id, reason: "missing" });
      continue;
    }
    const reason = mismatch(row, target);
    if (reason) {
      skipped.push({ id: target.id, reason });
      continue;
    }
    const reading = readings.find(item => applicationUrls(target.ashbyId).includes(item.url));
    if (!reading || !closureIsDirect(reading, target.ashbyId)) {
      skipped.push({ id: target.id, reason: "closure" });
      continue;
    }
    convert.push({ id: target.id, title: target.title, sql: conversionSql(target), rollback: rollbackSql(target) });
  }
  return { convert, skipped };
}

export function conversionWriteAllowed(consent: { readersReady: boolean; liveWrite: boolean }) {
  return consent.readersReady === true && consent.liveWrite === true;
}
