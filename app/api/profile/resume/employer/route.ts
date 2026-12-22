import { createClient } from "@/utils/supabase/server";
import { apiProvider, eligible, enrich } from "@/lib/resume/review/enrich";

// Only the selected company name crosses the network. Match domain hints from
// PDF annotations in the browser. Never send a PDF, URL or personal profile.
export async function POST(request: Request) {
  const reply = (data: object, status = 200) =>
    Response.json(data, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return reply({ error: "Unauthorized" }, 401);
    if (
      request.headers.get("x-waterloo-profile") !== "employer" ||
      request.headers.get("sec-fetch-site") === "cross-site" ||
      Number(request.headers.get("content-length")) > 512
    )
      return reply({}, 400);
    const name = await request.text();
    if (!eligible(name) || name !== name.trim()) return reply({}, 400);
    // The public, rate-limited Epochal tier requires no personal account key.
    const provider = apiProvider({
      EPOCHAL_API_KEY: process.env.EPOCHAL_API_KEY || "keyless",
    })!;
    const hits = await provider.search(name + " official website");
    const candidates = await Promise.all(
      hits.slice(0, 3).map((hit) => enrich({ name: provider.name, search: async () => [hit] }, name)),
    );
    const websites = candidates.flatMap((c) => (c.website ? [c.website] : []));
    return reply({ websites: [...new Set(websites)] });
  } catch {
    return reply({ error: "Company lookup unavailable" }, 503);
  }
}
