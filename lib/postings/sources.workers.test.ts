// Intent: the live site shows the employer's description. Node accepts fetch options that Cloudflare Workers refuses,
// so this runs the reader in the installed Workers runtime, with the live site's settings and saved real answers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createTestHarness, unstable_readConfig } from "wrangler";
import { ashbyUrl, fixture, growth } from "./fixtures/web.ts";

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const { compatibility_date, compatibility_flags } = unstable_readConfig({ config: path("../../wrangler.jsonc") });
const board = "https://api.ashbyhq.com/posting-api/job-board/ramp";
const page = "https://www.ycombinator.com/companies/revyl/jobs/d5wDFIK-gtm-intern";
const jobs = [
  { id: "board", company: "Ramp", position: "Paid Growth Lead, International", contactUrl: ashbyUrl(growth) },
  { id: "page", company: "Revyl", position: "GTM Intern", contactUrl: page },
];

test("on Workers the reader gets a board's and a job page's text, and never follows a redirect", async t => {
  const answer = (name: string, type: string) => () => new Response(fixture(name), { headers: { "content-type": type } });
  const saved = { [board]: answer("ashby.json", "application/json"), [page]: answer("yc-intern-page.html", "text/html") };
  const moved = (from: string) => () => new Response(null, { status: 302, headers: { location: from + "?moved" } });
  let web: Record<string, () => Response> = saved;
  let asked: string[] = [];
  // The harness sends the Worker's own requests here.
  t.mock.method(globalThis, "fetch", async (url: string) => {
    asked.push(url);
    return web[url]();
  });
  const server = createTestHarness({
    workers: [{ config: { name: "reader", main: path("fixtures/readerWorker.ts"), compatibility_date, compatibility_flags } }],
  });
  t.after(() => server.close());
  await server.listen();
  const read = async () => {
    const response = await server.fetch("/", { method: "POST", body: JSON.stringify(jobs) });
    const { text, failed } = await response.json() as { text: Record<string, string>; failed: string[] };
    return { text, failed: failed.sort() };
  };

  const { text, failed } = await read();
  assert.deepEqual(failed, []);
  assert.match(text.board, /^Ramp is building the smart infrastructure for finance teams/);
  assert.match(text.page, /^We're looking for an gtm intern who is technically strong/);

  // Each redirect leads to the saved answer, so following one would read its text.
  web = { [board]: moved(board), [board + "?moved"]: saved[board], [page]: moved(page), [page + "?moved"]: saved[page] };
  asked = [];
  assert.deepEqual(await read(), { text: {}, failed: ["board", "page"] });
  assert.deepEqual(asked.sort(), [board, page]);
});
