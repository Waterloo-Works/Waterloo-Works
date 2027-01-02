import type { Metadata } from "next";
import { formatEmploymentType } from "./formatEmploymentType.ts";

export const origin = process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "https://waterloo.app");
export const defaultIcon = "/share-assets/waterloo.png";

export function touchIcon(icon: string | null) {
  if (!icon) return defaultIcon;
  return icon.endsWith(".svg") ? icon.replace("/company-icons/", "/share-assets/").replace(/\.svg$/, ".png") : icon;
}

export const jobPath = (id: string, slug?: string) =>
  (slug ? "/companies/" + encodeURIComponent(slug) : "") + "/jobs/" + encodeURIComponent(id);

export function legacySlug(job: { position: string; company: string; location: string }) {
  return [job.position, job.company, job.location].join("-").toLowerCase()
    .replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}

export type Card = {
  key: string;
  heading: string;
  caption: string;
  title: string;
  description: string;
  icon: string | null;
};

type Job = {
  id: string; company: string; position: string; employmentType: string;
  location: string; companyImageUrl: string | null;
};

export function jobCard(job: Job): Card {
  const title = job.position + " at " + job.company;
  const caption = [job.company, job.location].filter(Boolean).join(" · ");
  return {
    key: "job/" + encodeURIComponent(job.id), title, heading: job.position, caption,
    description: [formatEmploymentType(job.employmentType), job.location, job.company].filter(Boolean).join(" · "),
    icon: job.companyImageUrl,
  };
}

export function companyCard(company: { slug: string; name: string; summary: string },
  count: number, icon: string | null, partner = false): Card {
  const caption = partner ? "Partner with Waterloo.app" : count === 0 ? "Company profile" :
    count === 1 ? "1 open role" : count + " open roles";
  return {
    key: (partner ? "partner/" : "company/") + encodeURIComponent(company.slug),
    title: company.name + " · " + caption, heading: company.name, caption,
    description: company.summary, icon,
  };
}

const collections = {
  explore: ["Explore jobs", "Find openings by city"],
  companies: ["Companies", "Explore teams and their open roles"],
  jobs: ["All jobs", "Find your next role"],
  search: ["Job search", "Browse jobs and internships"],
  board: ["Job board", "Compare open roles"],
  resources: ["Resources", "Free tools, data, APIs and courses"],
} as const;

export function collectionCard(key: string): Card | null {
  if (!Object.hasOwn(collections, key)) return null;
  const [heading, caption] = collections[key as keyof typeof collections];
  return { key: "collection/" + key, heading, title: heading, caption, description: caption, icon: null };
}

export function listingMetadata(card: Card, path: string): Metadata {
  const { title, description, icon } = card;
  const url = new URL(path, origin).href;
  const image = new URL("/share/" + card.key, origin);
  const video = image.href + "/preview.mp4";
  const preview = {
    title, description, siteName: "Waterloo.app", url, type: "website" as const,
    images: [{ url: image.href, width: 1200, height: 630, type: "image/jpeg", alt: title }],
    videos: [{ url: video, secureUrl: video, width: 576, height: 304, type: "video/mp4" }],
  };
  return {
    title: title + " | Waterloo.app", description, alternates: { canonical: url },
    icons: { icon: icon ?? "/favicon.ico", apple: { url: touchIcon(icon), sizes: "180x180", type: "image/png" } },
    openGraph: preview,
    twitter: { card: "summary_large_image", title, description, images: preview.images },
  };
}
