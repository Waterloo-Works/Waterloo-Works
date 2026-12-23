import { jobQuery, pageOf } from "@/lib/listings";
import { production } from "@/lib/postings/links";
import { searchPostings } from "@/lib/postings/catalog";
import { markdownResponse, renderIndex } from "@/lib/postings/render";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  if (params.get("ref") === "waterloo.app") params.delete("ref");
  const parsed = jobQuery.safeParse(Object.fromEntries(params));
  if (!parsed.success || /@|(?:https?:|bearer |ww_submit_|sb_secret_)/i.test([...params.values()].join(" ")))
    return markdownResponse("Use public job keywords, company, location, type, limit or offset.\n", 400);
  try {
    const { q, company, location, type, limit, offset } = parsed.data;
    const rows = await searchPostings({ collection: parsed.data.collection, query: q, company, location, employmentType: type, limit, offset });
    const { results, nextOffset } = pageOf(rows, limit, offset);
    const next = new URL("/jobs.md", production);
    for (const [key, value] of Object.entries(parsed.data)) if (value) next.searchParams.set(key, String(value));
    next.searchParams.set("offset", String(nextOffset));
    next.searchParams.set("ref", "waterloo.app");
    return markdownResponse(renderIndex(results, nextOffset === null ? null : next.href, parsed.data.collection === "core"));
  } catch {
    return markdownResponse("Listings temporarily unavailable.\n", 503);
  }
}
