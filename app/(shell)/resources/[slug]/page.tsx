import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import Markdown from "react-markdown";
import { JsonLd } from "@/components/JsonLd";
import { SponsorSlot } from "@/components/SponsorSlot";
import { domainFromUrl } from "@/lib/company";
import { categoryPath, findCategory, goodPath, tagLabel, tagPath } from "@/lib/goods/categories";
import { findGood } from "@/lib/goods/goods";
import { goodsMetadata } from "@/lib/goods/metadata";
import { goodData } from "@/lib/goods/structuredData";
import { prisma } from "@/utils/prisma";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

const find = cache(async (slug: string) => await findGood(prisma, slug) ?? notFound());

export async function generateMetadata({ params }: Props) {
  const good = await find((await params).slug);
  return goodsMetadata(good.name, good.description, goodPath(good.slug));
}

export default async function GoodPage({ params }: Props) {
  const good = await find((await params).slug);
  const category = findCategory(good.category);
  return <article className="mx-auto max-w-3xl px-5 py-9 sm:px-10 sm:py-16">
    <JsonLd data={goodData(good)} />
    <Link href={category ? categoryPath(category.slug) : "/resources"} className="text-muted-foreground hover:underline">
      ← {category?.title ?? "Resources"}
    </Link>
    <h1 className="mb-4 mt-6 text-balance font-header text-4xl tracking-tight-04 sm:text-h2">{good.name}</h1>
    <p className="text-lg leading-normal">{good.description}</p>
    {good.content && <div className="prose prose-stone mt-3 max-w-none dark:prose-invert"><Markdown>{good.content}</Markdown></div>}
    {/^https?:\/\//i.test(good.url) && <a href={good.url} target="_blank" rel="noopener noreferrer"
      className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90">
      {domainFromUrl(good.url)} <ArrowUpRight size={16} aria-hidden />
    </a>}
    {good.tags.length > 0 && <ul aria-label="Tags" className="mt-6 flex flex-wrap items-center gap-x-5 text-sm text-muted-foreground">
      {good.tags.map(({ tag, hasPage }) => <li key={tag} className="inline-flex min-h-11 items-center">
        {hasPage ? <Link href={tagPath(tag)} className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-foreground">{tagLabel(tag)}</Link> : tagLabel(tag)}
      </li>)}
    </ul>}
    <SponsorSlot placement="good" />
  </article>;
}
