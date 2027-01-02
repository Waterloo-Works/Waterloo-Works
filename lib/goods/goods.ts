import type { Prisma, PrismaClient } from "@prisma/client";
import { findCategory } from "./categories.ts";
import firstBatch from "./firstBatch.json" with { type: "json" };

type Goods = Pick<PrismaClient, "resource">;

/** Kept for Resources' own pages, some still to come, so no good may take these addresses. */
export const reservedSlugs = ["category", "tag", "submit", "feed.xml"];

/** How many goods a tag needs before it has a page. */
const tagPageGoods = 3;

/**
 * The goods this site shows. Preview and the live site share one database: the live site shows only published goods, and
 * preview also shows the first batch before it is published.
 */
export function shownGoods(): Prisma.ResourceWhereInput {
  const published = { published: true };
  return {
    slug: { notIn: reservedSlugs },
    OR: process.env.NEXT_PUBLIC_IS_PREVIEW === "1"
      ? [published, { slug: { in: firstBatch.map(good => good.slug) } }] : [published],
  };
}

const listed = { slug: true, name: true, description: true, category: true } as const;
export type ListedGood = Prisma.ResourceGetPayload<{ select: typeof listed }>;

// The judge's rank first. A good it has not read yet follows, by name.
const order: Prisma.ResourceOrderByWithRelationInput[] = [{ rank: { sort: "asc", nulls: "last" } }, { name: "asc" }];

// Async, so a site with no database connection rejects here like any failed read instead of throwing past the page's catch.
export const allGoods = async (db: Goods) => db.resource.findMany({ where: shownGoods(), orderBy: order, select: listed });

/** The category and its goods, or null when it has no page. Waterloo always has one, for the university's own links. */
export async function goodsInCategory(db: Goods, slug: string) {
  const category = findCategory(slug);
  if (!category) return null;
  const goods = await db.resource.findMany({ where: { ...shownGoods(), category: slug }, orderBy: order, select: listed });
  return goods.length || slug === "waterloo" ? { category, goods } : null;
}

/** The goods with this tag, or null when there are too few for a page. */
export async function goodsWithTag(db: Goods, tag: string) {
  const goods = await db.resource.findMany({ where: { ...shownGoods(), tags: { has: tag } }, orderBy: order, select: listed });
  return goods.length >= tagPageGoods ? goods : null;
}

/** The tags of these goods that have a page. */
export function tagsWithPages(goods: { tags: string[] }[]) {
  const counts = new Map<string, number>();
  for (const { tags } of goods) for (const tag of new Set(tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].filter(([, count]) => count >= tagPageGoods).map(([tag]) => tag).sort();
}

export async function findGood(db: Goods, slug: string) {
  const good = await db.resource.findFirst({
    where: { AND: [{ slug }, shownGoods()] },
    select: { ...listed, content: true, url: true, tags: true },
  });
  if (!good) return null;
  const related = await db.resource.findMany({ where: { ...shownGoods(), tags: { hasSome: good.tags } }, select: { tags: true } });
  const pages = tagsWithPages(related);
  return { ...good, tags: good.tags.map(tag => ({ tag, hasPage: pages.includes(tag) })) };
}

/** Whether /resources/<...parts> has a page. */
export async function goodsPageExists(db: Goods, parts: string[]) {
  const [first, name] = parts;
  if (parts.length === 1) return !!await db.resource.findFirst({ where: { AND: [{ slug: first }, shownGoods()] }, select: { id: true } });
  if (parts.length !== 2) return false;
  if (first === "category") return !!await goodsInCategory(db, name);
  return first === "tag" && !!await goodsWithTag(db, name);
}
