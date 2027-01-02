import { publicTitle } from "./parse";
import { rankCore } from "./core";
import { mentions } from "./keywords";
import { prisma } from "@/utils/prisma";
import { jobIdPattern } from "../mcp/jobLinks";
import { atLocation } from "../search/directory";
import { includesTerms } from "./render";
import { paySelect, publicPay } from "./pay";
import { sharedDescriptions } from "./sourceGone";
import seed from "./snapshot.generated.json";
import type { JobSearchFilters } from "../mcp/jobCatalog";

const fields = {
  id: true, company: true, position: true, location: true, employmentType: true,
  tags: true, createdAt: true, ...paySelect, companyUrl: true, contactUrl: true,
} as const;
export async function posting(id: string) {
  if (!jobIdPattern.test(id)) return null;
  const row = await prisma.job.findFirst({
    where: { id, status: "APPROVED" }, select: { ...fields, notes: true, reviewedBy: true, sourceGoneAt: true },
  });
  if (!row) return null;
  const [doc] = await sharedDescriptions([row], seed);
  const { reviewedBy: _reviewer, sourceGoneAt: _gone, ...shown } = row;
  return { row: publicPay(shown), doc };
}

// Compute one order before applying filters. Only public fields leave this module.
export async function rankedPostings() {
  const rows = await prisma.job.findMany({
    where: { status: "APPROVED" }, select: { ...fields, notes: true, reviewedBy: true, sourceGoneAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  const docs = await sharedDescriptions(rows, seed);
  const ranks = rankCore(rows, docs);
  return rows.map(({ notes: _notes, reviewedBy: _reviewer, sourceGoneAt: _gone, ...row }, i) => ({
    ...publicPay(row), position: publicTitle(row.position), core: ranks.get(row.id), body: docs[i].body,
  })).filter(job => job.position);
}

export async function searchPostings({ collection, query, company, location, employmentType, limit, offset }: JobSearchFilters) {
  const rows = await rankedPostings();
  const place = location?.trim().toLowerCase();
  const results = rows.filter(row =>
    (!collection || row.core) &&
    (!employmentType || row.employmentType === employmentType) &&
    (!company || row.company.toLowerCase().includes(company.toLowerCase())) &&
    (!place || atLocation(row, place)) &&
    (!query || includesTerms(row, row.body, query))
  );
  if (collection) results.sort((a, b) => a.core!.rank - b.core!.rank);
  return results.slice(offset, offset + limit + 1).map(({ body, ...row }) => ({
    ...row, mentions: mentions(row.position, row.tags, body),
  }));
}
