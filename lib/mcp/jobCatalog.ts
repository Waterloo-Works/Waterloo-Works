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

export type CatalogJob = Prisma.JobGetPayload<{ select: typeof publicFields }>;

export type JobSearchFilters = {
  query?: string;
  company?: string;
  location?: string;
  employmentType?: CatalogJob["employmentType"];
  limit: number;
  offset: number;
};

function literalContains(value: string): Prisma.StringFilter {
  return { contains: value.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" };
}

export function searchJobs({ query, company, location, employmentType, limit, offset }: JobSearchFilters) {
  const terms = query?.split(/\s+/).slice(0, 8) ?? [];
  return prisma.job.findMany({
    where: {
      status: "APPROVED",
      company: company ? literalContains(company) : undefined,
      location: location ? literalContains(location) : undefined,
      employmentType,
      AND: terms.map(term => {
        const contains = literalContains(term);
        return { OR: [{ position: contains }, { company: contains }, { location: contains }] };
      }),
    },
    select: publicFields,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: offset,
    take: limit + 1,
  });
}

export function getJob(id: string) {
  return prisma.job.findUnique({
    where: { id, status: "APPROVED" },
    select: { ...publicFields, notes: true },
  });
}

export async function getAvailableJobIds(ids: string[]): Promise<string[]> {
  const rows = await prisma.job.findMany({
    where: { id: { in: ids }, status: "APPROVED" },
    select: { id: true },
  });
  const available = new Set(rows.map(job => job.id));
  return ids.filter(id => available.has(id));
}
