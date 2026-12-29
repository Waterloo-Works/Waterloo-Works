import { rankedPostings, searchPostings } from "../postings/catalog";
import { prisma } from "@/utils/prisma";

type Ranked = Awaited<ReturnType<typeof rankedPostings>>[number];
export type CatalogJob = Omit<Ranked, "body" | "companyUrl" | "contactUrl" | "core" | "cash" | "equity"> &
  Partial<Pick<Ranked, "core" | "cash" | "equity">>;

export type JobSearchFilters = {
  query?: string;
  collection?: "core";
  company?: string;
  location?: string;
  employmentType?: CatalogJob["employmentType"];
  limit: number;
  offset: number;
};

export const searchJobs = searchPostings;

export async function getJob(id: string) {
  const result = (await rankedPostings()).find(job => job.id === id);
  if (!result) return null;
  const { body, ...row } = result;
  return { ...row, notes: body || null };
}

export async function getAvailableJobIds(ids: string[]): Promise<string[]> {
  const rows = await prisma.job.findMany({
    where: { id: { in: ids }, status: "APPROVED" },
    select: { id: true },
  });
  const available = new Set(rows.map(job => job.id));
  return ids.filter(id => available.has(id));
}
