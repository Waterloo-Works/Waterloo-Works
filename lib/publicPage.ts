import type { PrismaClient } from "@prisma/client";
import { companyKey } from "./company.ts";
import { publicJobFilter } from "./jobs/archive.ts";
import { publicTitle } from "./postings/parse.ts";
import { legacySlug } from "./listingBrand.ts";

type Listings = Pick<PrismaClient, "job" | "company" | "resource">;

function parts(pathname: string): string[] | null {
  if (!pathname.startsWith("/")) return null;
  try {
    const decoded = pathname.replace(/\/+$/, "").split("/").slice(1).map(part => decodeURIComponent(part));
    // Postgres refuses a null byte with an error, which would read as an outage.
    if (decoded.some(part => part.length === 0 || part.includes("\0"))) return null;
    return decoded;
  } catch {
    return null;
  }
}

type Posting = { id: string; position: string; company: string; location: string };

/**
 * Which approved job an address opens. The job page and the missing-page check share it, so neither can hide a job the
 * other shows. Older title-company-location links work only when unambiguous.
 */
export function matchPosting<J extends Posting, C extends { slug: string; name: string }>(jobs: J[], companies: C[], key: string, slug?: string) {
  const byId = jobs.find(job => job.id === key);
  const matches = byId ? [byId] : jobs.filter(job => legacySlug(job) === key);
  if (matches.length !== 1) return null;
  const [job] = matches;
  const team = companies.find(company => companyKey(company.name) === companyKey(job.company));
  return slug !== undefined && team?.slug !== slug ? null : { job, team };
}

async function jobExists(db: Listings, key: string, slug?: string) {
  const [jobs, companies] = await Promise.all([
    db.job.findMany({ where: publicJobFilter, select: { id: true, position: true, company: true, location: true } }),
    db.company.findMany({ select: { slug: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const match = matchPosting(jobs, companies, key, slug);
  return !!match && !!publicTitle(match.job.position);
}

/** 204 when the address has a public page, 404 when it does not. A database error rejects instead of answering 404. */
export async function publicPageStatus(pathname: string, db: Listings): Promise<204 | 404> {
  const decoded = parts(pathname);
  if (!decoded) return 404;
  const [kind, first, middle, last] = decoded;
  if (kind === "jobs" && decoded.length === 2) return await jobExists(db, first) ? 204 : 404;
  if (kind === "companies" && decoded.length === 2) {
    return await db.company.findUnique({ where: { slug: first }, select: { slug: true } }) ? 204 : 404;
  }
  if (kind === "companies" && decoded.length === 4 && middle === "jobs") {
    return await jobExists(db, last, first) ? 204 : 404;
  }
  if (kind === "resources" && decoded.length === 2) {
    return await db.resource.findFirst({ where: { slug: first, published: true }, select: { id: true } }) ? 204 : 404;
  }
  return 404;
}
