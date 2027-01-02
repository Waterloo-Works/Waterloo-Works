import { cache } from "react";
import { notFound } from "next/navigation";
import { GoodsPage } from "@/components/GoodsPage";
import { tagPath, tagTitle } from "@/lib/goods/categories";
import { goodsWithTag } from "@/lib/goods/goods";
import { goodsMetadata, named } from "@/lib/goods/metadata";
import { prisma } from "@/utils/prisma";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ name: string }> };

const find = cache(async (tag: string) => await goodsWithTag(prisma, tag) ?? notFound());

export async function generateMetadata({ params }: Props) {
  const tag = (await params).name;
  return goodsMetadata(tagTitle(tag) + ": free resources", named(await find(tag)), tagPath(tag));
}

export default async function TagPage({ params }: Props) {
  const tag = (await params).name;
  return <GoodsPage title={tagTitle(tag)} goods={await find(tag)} />;
}
