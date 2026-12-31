import type { MetadataRoute } from "next";
import type { PrismaClient } from "@prisma/client";
import { publicJobFilter } from "./jobs/archive.ts";
import { jobPath, origin } from "./listingBrand.ts";

type Database = Pick<PrismaClient, "job" | "company" | "blog" | "resource">;

// No date on these: nothing records when they last changed, and a made-up one teaches search engines to ignore the rest.
const fixedPages: [path: string, changeFrequency: "hourly" | "daily" | "weekly" | "monthly" | "yearly", priority: number][] = [
  ["", "daily", 1],
  ["/jobs", "hourly", 0.9],
  ["/directory", "daily", 0.8],
  ["/companies", "daily", 0.8],
  ["/resources", "weekly", 0.8],
  ["/agents", "monthly", 0.7],
  ["/blog", "weekly", 0.7],
  ["/explore", "daily", 0.6],
  ["/post-job", "monthly", 0.5],
  ["/terms", "yearly", 0.2],
  ["/privacy", "yearly", 0.2],
];

/** A failed read throws. Search engines keep the last good sitemap on an error, but drop pages missing from a short one. */
export async function sitemapEntries(db: Database): Promise<MetadataRoute.Sitemap> {
  const [jobs, companies, posts, resources] = await Promise.all([
    db.job.findMany({ where: publicJobFilter, orderBy: { updatedAt: "desc" }, select: { id: true, company: true, updatedAt: true } }),
    db.company.findMany({ orderBy: { slug: "asc" }, select: { slug: true, name: true } }),
    db.blog.findMany({ where: { published: true }, orderBy: { updatedAt: "desc" }, select: { slug: true, updatedAt: true } }),
    db.resource.findMany({ where: { published: true }, orderBy: { updatedAt: "desc" }, select: { slug: true, updatedAt: true } }),
  ]);
  const slugs = new Map(companies.map(company => [company.name, company.slug]));

  return [
    ...fixedPages.map(([path, changeFrequency, priority]) => ({ url: origin + path, changeFrequency, priority })),
    ...jobs.map(job => ({
      url: origin + jobPath(job.id, slugs.get(job.company)),
      lastModified: job.updatedAt, changeFrequency: "daily" as const, priority: 0.8,
    })),
    ...companies.map(company => ({
      url: origin + "/companies/" + encodeURIComponent(company.slug),
      // Company rows carry no time. Their page lists the open roles, so the newest role's change is the page's.
      lastModified: jobs.find(job => job.company === company.name)?.updatedAt,
      changeFrequency: "daily" as const, priority: 0.7,
    })),
    ...posts.map(post => ({
      url: origin + "/blog/" + encodeURIComponent(post.slug),
      lastModified: post.updatedAt, changeFrequency: "monthly" as const, priority: 0.6,
    })),
    ...resources.map(resource => ({
      url: origin + "/resources/" + encodeURIComponent(resource.slug),
      lastModified: resource.updatedAt, changeFrequency: "monthly" as const, priority: 0.7,
    })),
  ];
}
