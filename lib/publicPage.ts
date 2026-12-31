import type { PrismaClient } from "@prisma/client";
import { publicJobFilter } from "./jobs/archive.ts";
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

// Visibility matches the public pages: an approved job by id, or one unambiguous older title link, and the company
// slug when the address includes one. A closure note does not remove a job that is still approved.
async function jobExists(db: Listings, key: string, companySlug?: string) {
  let job = await db.job.findFirst({ where: { id: key, ...publicJobFilter }, select: { company: true } });
  if (!job) {
    const jobs = await db.job.findMany({ where: publicJobFilter, select: { position: true, company: true, location: true } });
    const matches = jobs.filter(row => legacySlug(row) === key);
    if (matches.length !== 1) return false;
    job = matches[0];
  }
  if (companySlug === undefined) return true;
  const company = await db.company.findUnique({ where: { name: job.company }, select: { slug: true } });
  return company?.slug === companySlug;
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
