import icons from "../public/company-icons/index.json" with { type: "json" };
import { domainFromUrl } from "./company.ts";

// The static inventory contains only reviewed assets from the companies' own sites.
// Never infer a company domain from a name or load an arbitrary image from a listing.
export function getFaviconUrl(website?: string | null): string | null {
  if (!website || !/^https?:\/\//i.test(website)) return null;
  const domain = domainFromUrl(website);
  if (!domain || !Object.hasOwn(icons, domain)) return null;
  return `/company-icons/${icons[domain as keyof typeof icons].file}`;
}
