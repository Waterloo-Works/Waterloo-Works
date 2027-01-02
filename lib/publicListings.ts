import { publicTitle } from "./postings/parse";
import { rankCore } from "./postings/core";
import { mentions } from "./postings/keywords";
import type { Gone } from "./postings/documents";
import type { SourceRow } from "./postings/sources";
import { sharedDescriptionBeforeRename, sharedDescriptions } from "./postings/sourceGone";
import seed from "./postings/snapshot.generated.json";
import { cache } from "react";
import { prisma } from "@/utils/prisma";
import { getFaviconUrl } from "./favicon";
import { publicJobFilter } from "./jobs/archive";
import { paySelect, publicPay } from "./postings/pay";
import { companyKey } from "./company";
import { companyCard, jobCard, collectionCard } from "./listingBrand";
import { matchPosting } from "./publicPage";
import { visibleAttachments } from "./postings/attachments";

export const publicCompanies = cache(() => prisma.company.findMany({ orderBy: { name: "asc" } }));

// A company profile is the single logo source even if a job has a different careers URL.
export const companyWebsites = cache(async () => new Map((await publicCompanies()).map(c => [companyKey(c.name), c.website])));

// The reviewer id only tells the description reader which notes were approved. It never leaves this module.
const approvedJobs = cache(async () => {
  // Never include the poster's email or user id.
  const [websites, jobs] = await Promise.all([companyWebsites(), prisma.job.findMany({
    where: publicJobFilter,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: {
      id: true, company: true, companyUrl: true,
      position: true, contact: true, contactUrl: true, location: true,
      employmentType: true, ...paySelect, notes: true,
      voiceNoteUrl: true, tags: true, createdAt: true, updatedAt: true, reviewedBy: true, sourceGoneAt: true,
      attachments: { select: { id: true, name: true }, orderBy: { name: "asc" } },
    },
  })]);
  // Keep the original for matching board descriptions and legacy links only.
  return jobs.map(job => ({
    ...publicPay(job), publicPosition: publicTitle(job.position),
    attachments: visibleAttachments(job.attachments, process.env.SUPABASE_SECRET_KEY),
    companyImageUrl: getFaviconUrl(websites.get(companyKey(job.company)) ?? job.companyUrl),
  })).filter(job => job.publicPosition);
});

// Summary rows, including related jobs, never need a description.
function published(row: Awaited<ReturnType<typeof approvedJobs>>[number], body?: string) {
  const { reviewedBy: _reviewer, updatedAt: _updated, notes: _notes, publicPosition, sourceGoneAt: _gone, ...job } = row;
  return { ...job, position: publicPosition, notes: body || null };
}

export const publicJobs = cache(async () => (await approvedJobs()).map(job => published(job)));

export const searchDirectory = cache(async () => {
  const rows = await approvedJobs();
  const docs = await sharedDescriptions(rows, seed);
  const ranks = rankCore(rows, docs);
  return rows.map((row, i) => {
    const job = published(row, docs[i].body);
    return { ...job, core: ranks.get(job.id), mentions: mentions(job.position, job.tags, docs[i].body) };
  });
});

export const companyListing = cache(async (slug: string) => {
  const company = await prisma.company.findUnique({ where: { slug } });
  if (!company) return null;
  const key = companyKey(company.name);
  const jobs = (await publicJobs())
    .filter(job => companyKey(job.company) === key)
    .map(({ id, position, location, employmentType }) => ({ id, position, location, employmentType }));
  return { company, jobs, icon: getFaviconUrl(company.website) };
});

const summary = { id: true, company: true, companyUrl: true, position: true, location: true, employmentType: true } as const;

export const jobListing = cache(async (id: string) => {
  const job = await prisma.job.findFirst({ where: { id, ...publicJobFilter }, select: summary });
  if (!job) return null;
  const position = publicTitle(job.position);
  if (!position) return null;
  const website = (await companyWebsites()).get(companyKey(job.company)) ?? job.companyUrl;
  return { ...job, position, companyImageUrl: getFaviconUrl(website) };
});

export const publicPosting = cache(async (key: string, slug?: string) => {
  const [jobs, companies] = await Promise.all([approvedJobs(), publicCompanies()]);
  const match = matchPosting(jobs, companies, key, slug);
  if (!match) return null;
  const { team, job: source } = match;
  const nameKey = companyKey(source.company);
  const related = jobs.filter(j => companyKey(j.company) === nameKey && j.id !== source.id).slice(0, 5).map(job => published(job));
  const [description] = await sharedDescriptions([source], seed);
  return {
    job: published(source, description.body),
    revision: source.updatedAt.toISOString(),
    team,
    related,
  };
});

export const renamedDescription = (job: SourceRow & Gone, renamed: Omit<SourceRow, "id">) =>
  sharedDescriptionBeforeRename(job, renamed, seed);

export async function getCard(kind: string, id: string) {
  if (kind === "collection") return collectionCard(id);
  if (kind === "job") {
    const job = await jobListing(id);
    return job && jobCard(job);
  }
  if (kind !== "company" && kind !== "partner") return null;
  const data = await companyListing(id);
  return data && companyCard(data.company, data.jobs.length, data.icon, kind === "partner");
}
