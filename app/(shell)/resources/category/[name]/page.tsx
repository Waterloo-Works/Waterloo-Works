import { cache } from "react";
import { notFound } from "next/navigation";
import { GoodsPage } from "@/components/GoodsPage";
import { UniversityLinks } from "@/components/UniversityLinks";
import { categoryPath } from "@/lib/goods/categories";
import { goodsInCategory } from "@/lib/goods/goods";
import { goodsMetadata, named } from "@/lib/goods/metadata";
import { prisma } from "@/utils/prisma";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ name: string }> };

const find = cache(async (name: string) => await goodsInCategory(prisma, name) ?? notFound());

export async function generateMetadata({ params }: Props) {
  const { category, goods } = await find((await params).name);
  return goodsMetadata(category.title, named(goods) || "The University of Waterloo's own pages for students",
    categoryPath(category.slug));
}

export default async function CategoryPage({ params }: Props) {
  const { category, goods } = await find((await params).name);
  return <GoodsPage title={category.title} goods={goods}>
    {category.slug === "waterloo" && <UniversityLinks />}
  </GoodsPage>;
}
