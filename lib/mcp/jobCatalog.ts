import { rankedPostings, searchPostings } from "../postings/catalog";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/utils/prisma";

const publicFields = {
  id: true,
  position: true,
  company: true,
  location: true,
  employmentType: true,
  salaryMin: true,
  salaryMax: true,
  tags: true,
  createdAt: true,
} satisfies Prisma.JobSelect;

export type CatalogJob = Prisma.JobGetPayload<{ select: typeof publicFields }> & { core?: import("../postings/core").CorePick };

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
