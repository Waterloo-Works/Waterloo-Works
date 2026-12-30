// Stand-ins and real-response fixtures for the job link tests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importJobWith } from "../importJob.ts";
import { readPage } from "../jobPage.ts";
import type { Get } from "../publicFetch.ts";

export const fixture = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");
export const lever = JSON.parse(fixture("lever.json"));
export const greenhouse = JSON.parse(fixture("greenhouse.json"));
export const ashby = JSON.parse(fixture("ashby.json"));
export const leverUrl = "https://jobs.lever.co/leverdemo/ad208490-4052-4f91-a57e-433f2d1e484b";
export const greenhouseUrl = "https://job-boards.greenhouse.io/anthropic/jobs/4461450008";
export const stripeUrl = "https://stripe.com/careers/listing/ai-engineer/8144196";
export const ashbyUrl = (id: string) => "https://jobs.ashbyhq.com/ramp/" + id;
export const engineer = "34413f8d-26bf-4bbc-8ade-eb309a0e2245";
export const growth = "a6f959cb-1076-40d5-bfd1-7293cc77826b";
export const account = "707d5f91-bcf7-42b2-a0e6-8130bf13e56b";

export const json = (data: unknown) => () => Response.json(data);
export const html = (body: string) => () => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });
export const status = (code: number, headers?: Record<string, string>) => () => new Response(null, { status: code, headers });

// A failing role page leaves the employer unnamed, for cases that are about the API record alone.
export const pageDown = status(500);

export const deployed = { userAgent: "Cloudflare-Workers", capability: "cloudflare-public" };

// The Cloudflare edge as documented: a direct IP fetch answers 403 with error 1003.
export function web(routes: Record<string, () => Response>) {
  const asked: string[] = [];
  const get: Get = async url => {
    if (url === "http://192.0.2.1/") return new Response("error code: 1003", { status: 403 });
    asked.push(url);
    return routes[url]?.() ?? new Response(null, { status: 404 });
  };
  return { asked, get };
}
export async function read(link: string, routes: Record<string, () => Response>, timeout?: number) {
  const { asked, get } = web(routes);
  return { asked, result: await importJobWith(link, { get, ...deployed, timeout }) };
}
export async function job(link: string, routes: Record<string, () => Response>) {
  const { result } = await read(link, routes);
  assert.ok(result.ok, JSON.stringify(result));
  return result;
}
export async function reason(link: string, routes: Record<string, () => Response>, timeout?: number) {
  const { result } = await read(link, routes, timeout);
  return result.ok ? "read" : result.reason;
}

export const leverApi = "https://api.lever.co/v0/postings/leverdemo/ad208490-4052-4f91-a57e-433f2d1e484b";
export const greenhouseApi = "https://boards-api.greenhouse.io/v1/boards/anthropic/jobs/4461450008?pay_transparency=true";
export const ashbyApi = "https://api.ashbyhq.com/posting-api/job-board/ramp?includeCompensation=true";

export const stripe = fixture("stripe-page.html");
export const posting = (change: object) => stripe.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/,
  (_, open, raw, close) => {
    const data = JSON.parse(raw);
    Object.assign(data["@graph"][0], change);
    return open + JSON.stringify(data) + close;
  });
export const page = (body: string, link = stripeUrl) => readPage(body, new URL(link)).job;

export const plainPage = (inner: string) => "<html><head><title>Firmware Intern | Example</title></head><body>" +
  "<nav><a href='/'>Home nav</a></nav><main><h1>Firmware Intern</h1>" + inner + "</main><footer>Footer legal</footer></body></html>";
export const roleBody = "<h2>Responsibilities</h2><ul><li>Write board bring-up tests.</li></ul>";
