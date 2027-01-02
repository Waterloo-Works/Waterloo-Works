import { ArrowUpRight } from "lucide-react";
import { sponsors, type Sponsor } from "@/lib/goods/sponsors";

/** A sold place, marked as one. Draws nothing, not even a gap, while the place is not sold. */
export function SponsorSlot({ placement }: { placement: Sponsor["placement"] }) {
  const sponsor = sponsors.find(sold => sold.placement === placement);
  if (!sponsor) return null;
  const Place = placement === "index" ? "li" : "aside";
  return <Place className={placement === "index" ? "sm:col-span-2" : "mt-10"}>
    <a href={sponsor.url} target="_blank" rel="sponsored nofollow noopener"
      className="block rounded-xl bg-card p-3 ring-1 ring-inset ring-border transition-colors hover:bg-muted">
      <span className="text-xs text-muted-foreground">Sponsored</span>
      <span className="flex items-center gap-1 font-medium">{sponsor.name} <ArrowUpRight size={16} aria-hidden /></span>
      <span className="block text-sm text-muted-foreground">{sponsor.description}</span>
    </a>
  </Place>;
}
