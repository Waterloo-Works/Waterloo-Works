import type { ReactNode } from "react";
import Link from "next/link";
import { GoodsList } from "@/components/GoodsList";
import { JsonLd } from "@/components/JsonLd";
import type { ListedGood } from "@/lib/goods/goods";
import { goodsList } from "@/lib/goods/structuredData";

/** The page of one category or one tag. */
export function GoodsPage({ title, goods, children }: { title: string; goods: ListedGood[]; children?: ReactNode }) {
  return <section className="mx-auto max-w-4xl px-5 py-9 sm:px-10 sm:py-16">
    {goods.length > 0 && <JsonLd data={goodsList(title, goods)} />}
    <Link href="/resources" className="text-muted-foreground hover:underline">← Resources</Link>
    <h1 className="mb-6 mt-6 font-header text-4xl tracking-tight-04 sm:text-h2">{title}</h1>
    <GoodsList goods={goods}>{children}</GoodsList>
  </section>;
}
