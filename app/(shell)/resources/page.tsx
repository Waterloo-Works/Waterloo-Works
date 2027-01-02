import { Fragment } from "react";
import Link from "next/link";
import { ResourcesArt } from "@/components/CampusGoose";
import { GoodsList } from "@/components/GoodsList";
import { JsonLd } from "@/components/JsonLd";
import { UniversityLinks } from "@/components/UniversityLinks";
import { categories, categoryPath } from "@/lib/goods/categories";
import { allGoods } from "@/lib/goods/goods";
import { goodsMetadata } from "@/lib/goods/metadata";
import { goodsList } from "@/lib/goods/structuredData";
import { prisma } from "@/utils/prisma";

export const dynamic = "force-dynamic";
export const metadata = goodsMetadata("Free tools, data, APIs and courses",
  "Free tools, open datasets, public APIs, free credits, open source projects and free courses, each with what is free and its limits.",
  "/resources");

export default async function Resources() {
  const goods = await allGoods(prisma).catch(() => null);
  let above = 0;
  const sections = categories.map(category => {
    const inside = (goods ?? []).filter(good => good.category === category.slug);
    const section = { ...category, goods: inside, above };
    above += inside.length;
    return section;
  }).filter(section => section.goods.length || section.slug === "waterloo");
  const shown = sections.flatMap(section => section.goods);

  return <section className="mx-auto max-w-4xl px-5 py-9 sm:px-10 sm:py-16">
    {shown.length > 0 && <JsonLd data={goodsList("Resources", shown)} />}
    <header className="mb-6 flex items-center justify-between gap-3">
      <h1 className="font-header text-4xl tracking-tight-04 sm:text-h2">Resources</h1>
      <ResourcesArt className="w-20 shrink-0 sm:w-28" />
    </header>
    {!goods && <p role="alert">Most resources couldn’t load. Refresh to try again.</p>}
    {sections.length > 1 && <nav aria-label="Categories" className="mb-10 flex flex-wrap gap-2">
      {sections.map(({ slug, label }) => <Link key={slug} href={categoryPath(slug)}
        className="inline-flex min-h-11 items-center rounded-full border bg-card px-4 text-sm hover:bg-muted">{label}</Link>)}
    </nav>}
    {sections.map(({ slug, title, goods, above }) => <Fragment key={slug}>
      <h2 className="mb-3 mt-10 font-header text-2xl tracking-tight-02">{title}</h2>
      <GoodsList goods={goods} above={above}>{slug === "waterloo" && <UniversityLinks />}</GoodsList>
    </Fragment>)}
  </section>;
}
