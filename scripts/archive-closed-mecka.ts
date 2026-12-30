import { MECKA_TARGETS } from "../lib/jobs/archive.ts";
import { conversionSql, conversionWriteAllowed, planConversion, rollbackSql, type ClosureReading, type ConversionRow } from "../lib/jobs/archiveConversion.ts";

// Prepared conversion for the two closed Mecka AI listings. It never reads DATABASE_URL.
// A write needs readers on both sites and a separate live consent, then an explicit database
// address passed by the operator. This file does not open a connection.

export function conversionEntry(env: Record<string, string | undefined>) {
  const allowed = conversionWriteAllowed({
    readersReady: env.ARCHIVE_READERS_READY === "1",
    liveWrite: env.ARCHIVE_LIVE_CONSENT === "1",
  });
  if (!allowed) return { wrote: false as const, reason: "consent" };
  if (!env.ARCHIVE_DATABASE_URL) return { wrote: false as const, reason: "database" };
  return { wrote: false as const, reason: "not run from this entry" };
}

export function describePlan(rows: ConversionRow[], readings: ClosureReading[]) {
  return planConversion(rows, readings);
}

export function preparedStatements() {
  return MECKA_TARGETS.map(target => ({
    id: target.id,
    title: target.title,
    sql: conversionSql(target),
    rollback: rollbackSql(target),
  }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = conversionEntry(process.env);
  console.log(result.wrote ? "Wrote archived values." : "No write. " + result.reason + ".");
}
