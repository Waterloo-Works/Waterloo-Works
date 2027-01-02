import { ArrowUpRight } from "lucide-react";
import { goodsRow } from "@/components/GoodsList";
import universityLinks from "@/app/(shell)/resources/university-links.json";

/** The university's own pages, as the last rows of the Waterloo list. */
export function UniversityLinks() {
  return universityLinks.map(item => <li key={item.url}>
    <a href={item.url} target="_blank" rel="noopener noreferrer" className={goodsRow}>
      <span className="flex items-center gap-1 font-medium">{item.title} <ArrowUpRight size={16} aria-hidden /></span>
    </a>
  </li>);
}
