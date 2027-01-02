import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { SponsorSlot } from "@/components/SponsorSlot";
import { goodPath } from "@/lib/goods/categories";
import type { ListedGood } from "@/lib/goods/goods";

export const goodsGrid = "-mx-3 grid gap-x-6 gap-y-1 sm:grid-cols-2";
export const goodsRow = "block h-full rounded-xl px-3 py-2.5 transition-colors hover:bg-muted";

/** The sponsor's place comes after the sixth good on a page, so a list that starts lower says how many are above it. */
export function GoodsList({ goods, above = 0, children }: { goods: ListedGood[]; above?: number; children?: ReactNode }) {
  return <ul className={goodsGrid}>
    {goods.map((good, index) => <Fragment key={good.slug}>
      <li>
        <Link href={goodPath(good.slug)} className={goodsRow}>
          <span className="block font-medium">{good.name}</span>
          <span className="mt-0.5 block text-sm leading-normal text-muted-foreground">{good.description}</span>
        </Link>
      </li>
      {above + index === 5 && <SponsorSlot placement="index" />}
    </Fragment>)}
    {children}
  </ul>;
}
