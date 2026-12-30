// The one request that reads a job link for a signed-in poster. It saves nothing and logs nothing.
import { chargeOutcome } from "../auth/codeRequest.ts";
import { requesterOf } from "../auth/requester.ts";
import type { Employer } from "../drafts/policy.ts";
import { curated } from "./curated.ts";
import { ImportError, type Imported } from "./jobFacts.ts";
import { checkLink } from "./jobLink.ts";
import { readCapped } from "./publicFetch.ts";

export type Deps = {
  preview: boolean;
  userId(): Promise<string | null>;
  // Charges every scope or none, and throws RATE_LIMIT when one is spent.
  charge(scopes: readonly (readonly [string, number])[]): Promise<void>;
  read(link: string): Promise<Imported>;
  employers(): Promise<Employer[]>;
};

// Hourly. The destination's limit is shared by everyone, so no crowd of accounts can hammer one site.
export const importLimits = { account: 20, network: 40, destination: 200 } as const;
export const maxImportBody = 4096;

const reply = (status: number, data: object) => Response.json(data, { status, headers: {
  "Cache-Control": "private, no-store, no-transform", "X-Content-Type-Options": "nosniff",
} });

export async function importRequest(req: Request, deps: Deps) {
  if (deps.preview) return reply(403, { ok: false, reason: "unavailable-here" });
  try {
    const url = new URL(req.url);
    if (url.search || req.headers.has("authorization") || req.headers.get("origin") !== url.origin ||
        !["same-origin", null].includes(req.headers.get("sec-fetch-site"))) {
      return reply(403, { ok: false, reason: "refused" });
    }
    const userId = await deps.userId();
    if (!userId) return reply(401, { ok: false, reason: "signed-out" });
    if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
      return reply(415, { ok: false, reason: "refused" });
    }
    let body: unknown;
    try {
      body = JSON.parse(await readCapped(new Response(req.body), maxImportBody, AbortSignal.timeout(3000)));
    } catch (error) {
      return reply(error instanceof ImportError && error.reason === "too-large" ? 413 : 400, { ok: false, reason: "refused" });
    }
    // The address is the whole request: form fields and files have no place in it.
    if (!body || typeof body !== "object" || Object.keys(body).join() !== "url") {
      return reply(400, { ok: false, reason: "refused" });
    }
    const link = checkLink((body as { url: unknown }).url);
    if (!link) return reply(200, { ok: false, reason: "invalid-link" });
    try {
      await deps.charge([
        ["import-account:" + userId, importLimits.account],
        // Cloudflare sets this header itself; a caller's own copy never reaches a Worker.
        ["import-ip:" + requesterOf(req.headers.get("cf-connecting-ip")), importLimits.network],
        ["import-host:" + link.hostname, importLimits.destination],
      ]);
    } catch (error) {
      return chargeOutcome(error) === "limited"
        ? reply(429, { ok: false, reason: "limited" }) : reply(503, { ok: false, reason: "failed" });
    }
    const found = await deps.read(link.href);
    if (!found.ok) return reply(200, { ok: false, reason: found.reason });
    // The curated list only adds to what was read, so losing it leaves the read facts standing.
    const employers = await deps.employers().catch(() => []);
    return reply(200, { ok: true, job: curated(found.job, found.source.url, employers), url: found.source.url });
  } catch {
    return reply(503, { ok: false, reason: "failed" });
  }
}
