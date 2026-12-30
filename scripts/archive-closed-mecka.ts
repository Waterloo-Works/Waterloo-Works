import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isClosureReading, prepareConversion, type ConversionInput } from "../lib/jobs/archiveConversion.ts";

// Read-only preparation for the two closed Mecka AI listings. It reads JSON from stdin and
// prints statements only for rows that still match and whose application readings all show
// "Job not found". It never opens a database connection. A mismatch is reported and omitted.
// Run a printed statement only after both sites can read ARCHIVED, and keep its returned
// updatedAt for the paired rollback.

function isInput(value: unknown): value is ConversionInput {
  if (!value || typeof value !== "object") return false;
  const input = value as ConversionInput;
  return Array.isArray(input.rows) && Array.isArray(input.readings) && input.readings.every(isClosureReading)
    && typeof input.convertedAt === "string" && typeof input.rolledBackAt === "string";
}

export function isConversionCli(metaUrl: string, argv1 = process.argv[1]) {
  if (!argv1) return false;
  try {
    return metaUrl === pathToFileURL(argv1).href;
  } catch {
    return false;
  }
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

if (isConversionCli(import.meta.url)) {
  process.stdout.write(JSON.stringify(conversionFromStdin(readFileSync(0, "utf8"))) + "\n");
}
