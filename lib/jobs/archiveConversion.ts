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

export function applicationUrls(ashbyId: string) {
  const base = "https://jobs.ashbyhq.com/mecka.ai/" + ashbyId;
  return [base, base + "?ref=waterloo.app", base + "/application"];
}

export type ClosureReading = {
  url: string;
  body: string | null;
  redirected: boolean;
  error: boolean;
};

const OPEN_LISTING = /<form\b|<input\b|\bapply now\b|\bsubmit application\b/i;

function closurePage(body: string) {
  if (OPEN_LISTING.test(body)) return false;
  const line = body.split("\n").map(part => part.trim()).find(Boolean) ?? "";
  return /^Job not found[.!]?$/i.test(line);
}

export function isClosureReading(value: unknown): value is ClosureReading {
  if (!value || typeof value !== "object") return false;
  const reading = value as Record<string, unknown>;
  return typeof reading.url === "string"
    && (typeof reading.body === "string" || reading.body === null)
    && typeof reading.redirected === "boolean"
    && typeof reading.error === "boolean";
}

// Every reading of the landing page, the Waterloo referral and the application form must be the
// closure page. A missing flag, a second open form, a redirect or buried text rejects the set.
export function closureIsDirect(readings: readonly unknown[], ashbyId: string) {
  if (!readings.every(isClosureReading)) return false;
  const urls = applicationUrls(ashbyId);
  return urls.every(url => {
    const relevant = readings.filter(reading => reading.url === url);
    if (!relevant.length) return false;
    return relevant.every(reading => {
      if (reading.error || reading.redirected || reading.body == null) return false;
      return closurePage(reading.body);
    });
  });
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

export type ConversionVersions = {
  convertedAt: string;
  rolledBackAt: string;
};

const STAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$/;

function canonicalStamp(value: string) {
  if (!STAMP.test(value)) return false;
  const [date, clock] = value.split(" ");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute, seconds] = clock.split(":");
  const second = Number(seconds.split(".")[0]);
  if (Number(hour) > 23 || Number(minute) > 59 || second >= 60) return false;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export function conversionVersions(versions: ConversionVersions) {
  if (!canonicalStamp(versions.convertedAt) || !canonicalStamp(versions.rolledBackAt)) return false;
  return TAKEDOWN_TIMESTAMP < versions.convertedAt && versions.convertedAt < versions.rolledBackAt;
}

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

export function conversionSql(target: typeof MECKA_TARGETS[number], versions: ConversionVersions) {
  return targetSql(target, `status = 'ARCHIVED',
    "archivedAt" = timestamp ${sqlString(TAKEDOWN_TIMESTAMP)},
    "updatedAt" = timestamp ${sqlString(versions.convertedAt)},
    "archiveReason" = ${sqlString(CLOSURE_EVIDENCE)},
    "rejectionReason" = NULL,
    "reviewedBy" = NULL`, `AND j."updatedAt" = timestamp ${sqlString(TAKEDOWN_TIMESTAMP)}
  AND j.status = 'REJECTED'
  AND j."reviewedBy" IS NULL
  AND j."rejectionReason" = ${sqlString(ORIGINAL_REJECTION)}
  AND j."archivedAt" IS NULL
  AND j."archiveReason" IS NULL`);
}

export function rollbackSql(target: typeof MECKA_TARGETS[number], versions: ConversionVersions) {
  return targetSql(target, `status = 'REJECTED',
    "rejectionReason" = ${sqlString(ORIGINAL_REJECTION)},
    "reviewedBy" = NULL,
    "archivedAt" = NULL,
    "archiveReason" = NULL,
    "updatedAt" = timestamp ${sqlString(versions.rolledBackAt)}`, `AND j.status = 'ARCHIVED'
  AND j."updatedAt" = timestamp ${sqlString(versions.convertedAt)}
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

export function planConversion(rows: ConversionRow[], readings: ClosureReading[], versions: ConversionVersions) {
  const convert: PlannedConversion[] = [];
  const skipped: { id: string; reason: string }[] = [];
  for (const row of rows) {
    if (!MECKA_TARGETS.some(target => target.id === row.id)) {
      skipped.push({ id: row.id, reason: row.position === EXCLUDED_TITLE ? "excluded" : "not a target" });
    }
  }
  if (!conversionVersions(versions)) {
    for (const target of MECKA_TARGETS) skipped.push({ id: target.id, reason: "version" });
    return { convert, skipped };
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
    if (!closureIsDirect(readings, target.ashbyId)) {
      skipped.push({ id: target.id, reason: "closure" });
      continue;
    }
    convert.push({
      id: target.id, title: target.title,
      sql: conversionSql(target, versions), rollback: rollbackSql(target, versions),
    });
  }
  return { convert, skipped };
}

export type ConversionInput = {
  rows: ConversionRow[];
  readings: ClosureReading[];
  convertedAt: string;
  rolledBackAt: string;
};

export function prepareConversion(input: ConversionInput) {
  const plan = planConversion(input.rows, input.readings, {
    convertedAt: input.convertedAt, rolledBackAt: input.rolledBackAt,
  });
  return { statements: plan.convert, skipped: plan.skipped };
}
