import { rankCore } from "./postings/core";
import { mentions } from "./postings/keywords";
import { readDescriptions } from "./postings/documents";
import seed from "./postings/snapshot.generated.json";
import { cache } from "react";
import { prisma } from "@/utils/prisma";
import { getFaviconUrl } from "./favicon";
import { publicJobFilter } from "./jobs/archive";
import { paySelect, publicPay } from "./postings/pay";
import { companyKey } from "./company";
import { companyCard, jobCard, collectionCard, legacySlug } from "./listingBrand";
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
      voiceNoteUrl: true, tags: true, createdAt: true, updatedAt: true, reviewedBy: true,
      attachments: { select: { id: true, name: true }, orderBy: { name: "asc" } },
    },
  })]);
  return jobs.map(job => ({ ...publicPay(job), attachments: visibleAttachments(job.attachments, process.env.SUPABASE_SECRET_KEY), companyImageUrl: getFaviconUrl(websites.get(companyKey(job.company)) ?? job.companyUrl) }));
});

const published = <T extends { reviewedBy: string | null; updatedAt: Date }>({ reviewedBy: _reviewer, updatedAt: _updated, ...job }: T) => job;

export const publicJobs = cache(async () => (await approvedJobs()).map(published));

// Send only compact ranking evidence to the browser. Full employer text stays on the detail page.
export const searchDirectory = cache(async () => {
  const rows = await approvedJobs();
  const docs = await readDescriptions(rows, seed);
  const ranks = rankCore(rows, docs);
  // Skills the posting mentions travel with the row, so searching "python" needs no description text in the browser.
  return rows.map(published).map((job, i) => ({ ...job, core: ranks.get(job.id), mentions: mentions(job.position, job.tags, docs[i].body) }));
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
  const website = (await companyWebsites()).get(companyKey(job.company)) ?? job.companyUrl;
  return { ...job, companyImageUrl: getFaviconUrl(website) };
});

export const publicPosting = cache(async (key: string, slug?: string) => {
  const [jobs, companies] = await Promise.all([publicJobs(), publicCompanies()]);
  // Accept older title-company-location links only when unambiguous and still approved.
  const byId = jobs.find(job => job.id === key);
  const matches = byId ? [byId] : jobs.filter(job => legacySlug(job) === key);
  if (matches.length !== 1) return null;
  const source = (await approvedJobs()).find(row => row.id === matches[0].id);
  if (!source) return null;
  const job = published(source);
  const nameKey = companyKey(job.company);
  const team = companies.find(c => companyKey(c.name) === nameKey);
  if (slug !== undefined && team?.slug !== slug) return null;
  const related = jobs.filter(j => companyKey(j.company) === nameKey && j.id !== job.id).slice(0, 5);
  const [description] = await readDescriptions([source], seed);
  return {
    job: { ...job, notes: description.body || null },
    revision: source.updatedAt.toISOString(),
    team,
    related,
  };
});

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
