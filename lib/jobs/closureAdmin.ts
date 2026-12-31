import { Prisma } from "@prisma/client";
import { prisma } from "@/utils/prisma";
import { formatCheckTime } from "./archive";
import { activeClosures, type ActiveClosure, type Query } from "./closureStore";
import type { ArchiveRead } from "./savedArchive";

// The production client does not forward $queryRawUnsafe, the one call that takes this text and its values as they are.
export const closureQuery: Query = (text, values) => {
  const order = Array.from(text.matchAll(/\$(\d+)/g), match => values[Number(match[1]) - 1]);
  return prisma.$queryRaw(Prisma.sql(text.split(/\$\d+/), ...order));
};

export async function closuresForAdmin(): Promise<ArchiveRead<ActiveClosure & { checked: string }>> {
  try {
    const rows = await activeClosures(closureQuery);
    // Formatted here because a browser's own time format can differ from the server's and break hydration.
    return { ok: true, jobs: rows.map(row => ({ ...row, checked: formatCheckTime(new Date(row.checkedAt)) })) };
  } catch (error) {
    // Preview deploys before the tables exist, and no check can have run without them.
    if (/\b42P01\b/.test(String(error))) return { ok: true, jobs: [] };
    return { ok: false };
  }
}
