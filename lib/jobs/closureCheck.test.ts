import assert from "node:assert/strict";
import { test } from "node:test";
import type { Get } from "../postings/publicFetch.ts";
import { checkClosure, closureTarget } from "./closureCheck.ts";
import {
  ashby, boardPage, electronics, itManager, listedJob, mechanical, meckaBoard, missingPage, openPage, shell,
} from "./closureFixtures.ts";

const target = (url: string) => {
  const found = closureTarget(url);
  assert.ok(found, url);
  return found;
};
const verdict = (url: string, get: Get, signal?: AbortSignal) => checkClosure(target(url), { get, signal });

test("Mecka AI's two closed roles read closed and the unlisted one with a working page reads open", async () => {
  const { get } = ashby();
  assert.equal(await verdict(itManager, get), "closed");
  assert.equal(await verdict(electronics + "/application?ref=waterloo.app", get), "closed");
  assert.equal(await verdict(mechanical, get), "open");
});

test("every request is a fresh, anonymous read that follows no redirect", async () => {
  const { get, requests } = ashby();
  await verdict(itManager, get);
  assert.deepEqual(requests.map(request => request.url),
    [itManager + "/application", meckaBoard, listedJob + "/application", itManager]);
  for (const { init } of requests) {
    assert.deepEqual([init?.method, init?.redirect, init?.credentials, init?.cache, init?.body],
      ["GET", "manual", "omit", "no-store", undefined]);
    assert.ok(init?.signal);
  }
});

const html = { "content-type": "text/html; charset=utf-8" };
const hanging = () => new Response(new ReadableStream({ start() {} }), { status: 404, headers: html });
const failures: Record<string, () => Response | Promise<Response>> = {
  "a dropped connection": () => { throw new TypeError("fetch failed"); },
  "a timeout": () => { throw new DOMException("Timed out", "TimeoutError"); },
  "a body cut off midway": () => new Response(new ReadableStream({ start: stream => stream.error(new Error("reset")) }), { status: 404, headers: html }),
  ...Object.fromEntries([401, 403, 410, 429, 451, 500, 502, 503].map(status => ["status " + status, () => shell({}, { status })])),
  "a Cloudflare challenge": () => shell({}, { status: 404, headers: { "cf-mitigated": "challenge" } }),
  "a redirect": () => new Response(null, { status: 302, headers: { ...html, location: meckaBoard } }),
  "a followed redirect": () => Object.defineProperty(missingPage(), "redirected", { value: true }),
  "a generic 404 page": () => new Response("<h1>Page not found</h1>", { status: 404, headers: html }),
  "the words alone": () => new Response("<h1>Job not found</h1>", { status: 404, headers: html }),
  "a shell without data": () => new Response("<div id=root></div><script src=/app.js></script>", { status: 200, headers: html }),
  "a shell with broken data": () => new Response("<script>\nwindow.__appData = {\"posting\":null;\n</script>", { status: 404, headers: html }),
  "a shell missing a field": () => new Response("<script>\nwindow.__appData = {\"maintenanceMode\":false,\"posting\":null};\n</script>", { status: 404, headers: html }),
  "a missing job served as 200": () => shell({}, { status: 200 }),
  "Ashby's maintenance page": () => shell({ maintenanceMode: true }),
  "another job": () => openPage(electronics),
  "another employer's job": () => shell({ organization: { hostedJobsPageSlug: "other" }, posting: { id: itManager.split("/")[4] } }, { status: 200 }),
  "a JSON body": () => Response.json({ posting: null }, { status: 404 }),
  "a body past the size limit": () => new Response("x".repeat(2_000_001), { status: 404, headers: html }),
};

for (const [name, reply] of Object.entries(failures)) {
  test(name + " says nothing about the job, on whichever page it lands", async () => {
    for (const page of [itManager + "/application", itManager, meckaBoard, listedJob + "/application"]) {
      assert.equal(await verdict(itManager, ashby({ [page]: reply }).get), "uncertain", page);
    }
    assert.equal(await verdict(mechanical, ashby({ [mechanical + "/application"]: reply }).get), "uncertain");
  });
}

test("a page that never finishes stops at the caller's limit, before its own eight seconds", async () => {
  const { get } = ashby({ [itManager + "/application"]: hanging });
  const limit = new AbortController();
  setTimeout(() => limit.abort(), 20);
  // Also keeps the process alive, because the timers behind AbortSignal.timeout do not.
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise(resolve => { timer = setTimeout(resolve, 2_000, "still reading"); });
  const first = await Promise.race([verdict(itManager, get, limit.signal), late]);
  clearTimeout(timer);
  assert.equal(first, "uncertain");
});

test("a missing job needs its employer's live board to agree", async () => {
  assert.equal(await verdict(itManager, ashby({ [meckaBoard]: missingPage }).get), "uncertain", "an unknown employer gets the same 404");
  const elsewhere = () => shell({ organization: { hostedJobsPageSlug: "other" }, jobBoard: { jobPostings: [] } }, { status: 200 });
  assert.equal(await verdict(itManager, ashby({ [meckaBoard]: elsewhere }).get), "uncertain", "another employer's board");
  assert.equal(await verdict(itManager, ashby({ [meckaBoard]: () => boardPage(listedJob, itManager) }).get), "uncertain", "still listed");
  assert.equal(await verdict(itManager, ashby({ [listedJob + "/application"]: missingPage }).get), "uncertain", "every job page is failing");
  assert.equal(await verdict(itManager, ashby({ [itManager]: () => openPage(itManager) }).get), "uncertain", "its own page still opens");
});

test("an outage that hides an open job never reads as a closure", async () => {
  const hidden = { [mechanical]: missingPage, [mechanical + "/application"]: missingPage };
  assert.equal(await verdict(mechanical, ashby(hidden).get), "closed", "the case each outage below must differ from");
  assert.equal(await verdict(mechanical, ashby({ ...hidden, [meckaBoard]: () => boardPage() }).get), "uncertain", "boards list nothing");
  assert.equal(await verdict(mechanical, ashby({ ...hidden, [listedJob + "/application"]: missingPage }).get), "uncertain", "no job opens");
  const short = ashby(Object.fromEntries([mechanical, mechanical + "/application"].map(page =>
    [page, () => short.requests.length <= 2 ? missingPage() : openPage(mechanical, { isListed: false })])));
  assert.equal(await verdict(mechanical, short.get), "uncertain", "it ends after two requests");
});

test("only a link to one Ashby posting is checked", () => {
  assert.equal(target("https://whop.com/careers/20c9c82d-6e5b-48bd-9883-4c14338bddbf/").application,
    "https://jobs.ashbyhq.com/whop/20c9c82d-6e5b-48bd-9883-4c14338bddbf/application");
  for (const url of [
    null, "", "not a link", meckaBoard, meckaBoard + "/mechanical", itManager + "/other", itManager.replace("https", "http"),
    itManager.replace("jobs.", "jobs.evil."), "https://user@jobs.ashbyhq.com/mecka.ai/20c9c82d-6e5b-48bd-9883-4c14338bddbf",
    "https://jobs.lever.co/mecka/20c9c82d-6e5b-48bd-9883-4c14338bddbf", "https://boards.greenhouse.io/mecka/jobs/123",
    "https://mecka.ai/careers?ashby_jid=20c9c82d-6e5b-48bd-9883-4c14338bddbf", "mailto:jobs@mecka.ai",
  ]) assert.equal(closureTarget(url), undefined, String(url));
});
