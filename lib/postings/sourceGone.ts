import { prisma } from "@/utils/prisma";
import { descriptionBeforeRename, readDescriptions, type Learned, type Row, type Share } from "./documents.ts";
import { scrape, type Snapshot, type SourceRow } from "./sources.ts";

// Store on the job what a read learned, so every server process stops showing a description the page no longer has.
// Two statements rather than a model update, because that would move the job's revision and refuse an edit form or review
// opened earlier. Preview shows the production jobs but, as with every other job write there, writes none. It only reads the time.
export const recordGone: Share = async ({ gone, back, at }: Learned) => {
  if (process.env.NEXT_PUBLIC_IS_PREVIEW === "1") return;
  try {
    // A search can finish after a poster saved a new title, company or link and cleared the time. The answer was for the
    // old page, so it reaches a job only while that is still what the job shows.
    for (const row of gone) await prisma.$executeRaw`
      UPDATE "Job" SET "sourceGoneAt" = ${new Date(at)} WHERE "id" = ${row.id}
        AND "position" = ${row.position} AND "company" = ${row.company} AND "contactUrl" = ${row.contactUrl}`;
    // Only the time this read saw is cleared, so a removal another process found since then stands.
    for (const row of back) await prisma.$executeRaw`
      UPDATE "Job" SET "sourceGoneAt" = NULL WHERE "id" = ${row.id} AND "sourceGoneAt" = ${row.sourceGoneAt}`;
  } catch (error) {
    // The page still renders. The other processes learn of the removal only from a later read, which asks the page again.
    console.warn("Could not record that the application page is gone:", error);
  }
};

/** The description readers with their answers shared between server processes. */
export const sharedDescriptions = (rows: Parameters<typeof readDescriptions>[0], seed: Snapshot) =>
  readDescriptions(rows, seed, scrape, Date.now(), recordGone);

export const sharedDescriptionBeforeRename = (row: Row, renamed: Omit<SourceRow, "id">, seed: Snapshot) =>
  descriptionBeforeRename(row, renamed, seed, scrape, recordGone);
