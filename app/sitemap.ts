import { sitemapEntries } from "@/lib/sitemap";
import { prisma } from "@/utils/prisma";

// Builds run without the database, so a sitemap made then would list no jobs.
export const dynamic = "force-dynamic";

export default function sitemap() {
  return sitemapEntries(prisma);
}
