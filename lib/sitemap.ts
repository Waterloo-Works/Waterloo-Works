import type { MetadataRoute } from "next";
import type { PrismaClient } from "@prisma/client";
import { publicJobFilter } from "./jobs/archive.ts";
import { companyKey } from "./company.ts";
import { categories, categoryPath, goodPath, tagPath } from "./goods/categories.ts";
import { shownGoods, tagsWithPages } from "./goods/goods.ts";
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

/** A failed read throws, so an incomplete sitemap is never published as if it were whole. */
export async function sitemapEntries(db: Database): Promise<MetadataRoute.Sitemap> {
  const [jobs, companies, posts, goods] = await Promise.all([
    db.job.findMany({ where: publicJobFilter, orderBy: { updatedAt: "desc" }, select: { id: true, company: true, updatedAt: true } }),
    db.company.findMany({ orderBy: { slug: "asc" }, select: { slug: true, name: true } }),
    db.blog.findMany({ where: { published: true }, orderBy: { updatedAt: "desc" }, select: { slug: true, updatedAt: true } }),
    db.resource.findMany({ where: shownGoods(), orderBy: { updatedAt: "desc" }, select: { slug: true, category: true, tags: true, updatedAt: true } }),
  ]);
  const slugs = new Map(companies.map(company => [companyKey(company.name), company.slug]));
  const goodsLists = [
    // Waterloo has a page before it has a good, for the university's own links.
    ...categories.filter(({ slug }) => slug === "waterloo" || goods.some(good => good.category === slug)).map(({ slug }) => categoryPath(slug)),
    ...tagsWithPages(goods).map(tagPath),
  ];

  return [
    ...fixedPages.map(([path, changeFrequency, priority]) => ({ url: origin + path, changeFrequency, priority })),
    ...jobs.map(job => ({
      url: origin + jobPath(job.id, slugs.get(companyKey(job.company))),
      lastModified: job.updatedAt, changeFrequency: "daily" as const, priority: 0.8,
    })),
    // No date: company rows carry no time, and the newest open role's would move backwards when that role closes.
    ...companies.map(company => ({
      url: origin + "/companies/" + encodeURIComponent(company.slug), changeFrequency: "daily" as const, priority: 0.7,
    })),
    ...posts.map(post => ({
      url: origin + "/blog/" + encodeURIComponent(post.slug),
      lastModified: post.updatedAt, changeFrequency: "monthly" as const, priority: 0.6,
    })),
    // No date on a list of goods: nothing records when a good left it.
    ...goodsLists.map(path => ({ url: origin + path, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...goods.map(good => ({
      url: origin + goodPath(good.slug),
      lastModified: good.updatedAt, changeFrequency: "monthly" as const, priority: 0.7,
    })),
  ];
}
