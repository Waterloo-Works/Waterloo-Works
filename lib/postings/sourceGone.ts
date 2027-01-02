import { Prisma } from "@prisma/client";
import { prisma } from "@/utils/prisma";
import { descriptionBeforeRename, readDescriptions, type Learned, type Share } from "./documents.ts";
import { scrape } from "./sources.ts";

// Store on the job what a read learned, so every server process stops showing a description the page no longer has.
// Two statements rather than a model update, because that would move the job's revision and refuse an edit form or review
// opened earlier.
export const recordGone: Share = async ({ gone, back, at }: Learned) => {
  try {
    if (gone.length) await prisma.$executeRaw`
      UPDATE "Job" SET "sourceGoneAt" = ${new Date(at)} WHERE "id" IN (${Prisma.join(gone.map(row => row.id))})`;
    // Only the time this read saw is cleared, so a removal another process found since then stands.
    for (const row of back) await prisma.$executeRaw`
      UPDATE "Job" SET "sourceGoneAt" = NULL WHERE "id" = ${row.id} AND "sourceGoneAt" = ${row.sourceGoneAt}`;
  } catch (error) {
    // The next read of the page answers again, so a lost record costs nothing that needs a retry.
    console.warn("Could not record that the application page is gone:", error);
  }
};

/** The description readers with their answers shared between server processes. */
export const sharedDescriptions: typeof readDescriptions = (rows, seed, load = scrape, now = Date.now()) =>
  readDescriptions(rows, seed, load, now, recordGone);

export const sharedDescriptionBeforeRename: typeof descriptionBeforeRename = (row, renamed, seed, load = scrape) =>
  descriptionBeforeRename(row, renamed, seed, load, recordGone);
