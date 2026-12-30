import { readFileSync } from "node:fs";
import { prepareConversion, type ConversionInput } from "../lib/jobs/archiveConversion.ts";

// Read-only preparation for the two closed Mecka AI listings. It reads JSON from stdin and
// prints statements only for rows that still match and whose application readings all show
// "Job not found". It never opens a database connection. A mismatch is reported and omitted.
// Run a printed statement only after both sites can read ARCHIVED, and keep its returned
// updatedAt for the paired rollback.

function isInput(value: unknown): value is ConversionInput {
  if (!value || typeof value !== "object") return false;
  const input = value as ConversionInput;
  return Array.isArray(input.rows) && Array.isArray(input.readings)
    && typeof input.convertedAt === "string" && typeof input.rolledBackAt === "string";
}

export function conversionFromStdin(text: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { statements: [], skipped: [], error: "input" };
  }
  if (!isInput(parsed)) return { statements: [], skipped: [], error: "input" };
  return { ...prepareConversion(parsed), error: undefined };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.stdout.write(JSON.stringify(conversionFromStdin(readFileSync(0, "utf8"))) + "\n");
}
