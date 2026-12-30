// The one request that reads a job link for a signed-in poster. It saves nothing and logs nothing.
import { chargeOutcome } from "../auth/codeRequest.ts";
import { requesterOf } from "../auth/requester.ts";
import type { Employer } from "../drafts/policy.ts";
import { curated } from "./curated.ts";
import type { Admit } from "./importJob.ts";
import { ImportError, type Imported, type Reason } from "./jobFacts.ts";
import { checkLink } from "./jobLink.ts";
import { readCapped } from "./publicFetch.ts";

export type Deps = {
  preview: boolean;
  user(): Promise<{ id: string; is_anonymous?: boolean } | null>;
  // Charges every scope or none, and throws RATE_LIMIT when one is spent.
  charge(scopes: readonly (readonly [string, number])[]): Promise<void>;
  read(link: string, admit: Admit): Promise<Imported>;
  employers(): Promise<Employer[]>;
};

const refusals: Partial<Record<Reason, number>> = { limited: 429, failed: 503 };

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
    const user = await deps.user();
    if (!user || user.is_anonymous) return reply(401, { ok: false, reason: "signed-out" });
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
        ["import-account:" + user.id, importLimits.account],
        // Cloudflare sets this header itself; a caller's own copy never reaches a Worker.
        ["import-ip:" + requesterOf(req.headers.get("cf-connecting-ip")), importLimits.network],
      ]);
    } catch (error) {
      return chargeOutcome(error) === "limited"
        ? reply(429, { ok: false, reason: "limited" }) : reply(503, { ok: false, reason: "failed" });
    }
    const found = await deps.read(link.href, async host => {
      try {
        await deps.charge([["import-host:" + host, importLimits.destination]]);
      } catch (error) {
        throw new ImportError(chargeOutcome(error));
      }
    });
    if (!found.ok) return reply(refusals[found.reason] ?? 200, { ok: false, reason: found.reason });
    // The curated list only adds to what was read, so losing it leaves the read facts standing.
    const employers = await deps.employers().catch(() => []);
    return reply(200, { ok: true, job: curated(found.job, found.source.url, employers), url: found.source.url });
  } catch {
    return reply(503, { ok: false, reason: "failed" });
  }
}
