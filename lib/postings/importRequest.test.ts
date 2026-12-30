// Intent (approved fill-form plan): the import route takes only a role address from a signed-in,
// same-origin poster, is off on preview, is limited by account, client IP and destination, answers
// privately, and accepts a curated employer only on a unique match.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ashby, ashbyApi, ashbyUrl, deployed, engineer, html, json, pageDown, stripe, stripeUrl, web } from "./fixtures/web.ts";
import { curated } from "./curated.ts";
import { importJobWith } from "./importJob.ts";
import { importRequest, type Deps } from "./importRequest.ts";

const endpoint = "https://waterloo.app/api/jobs/import";
const role = ashbyUrl(engineer);
const ramp = { name: "Ramp", website: "https://ramp.com", careersUrl: "https://jobs.ashbyhq.com/ramp" };

function server(change: Partial<Deps> = {}) {
  const read: string[] = [], charged: string[] = [];
  const deps: Deps = {
    preview: false,
    user: async () => ({ id: "poster-1" }),
    charge: async scopes => { charged.push(...scopes.map(([scope]) => scope)); },
    read: async link => {
      read.push(link);
      return { ok: true, job: { title: "Software Engineer" }, source: { url: link, fetched: "2026-12-29T00:00:00Z", fields: {} } };
    },
    employers: async () => [ramp],
    ...change,
  };
  return { deps, read, charged };
}
const request = (body: string, headers: Record<string, string> = {}) => new Request(endpoint, {
  method: "POST", body,
  headers: { origin: "https://waterloo.app", "sec-fetch-site": "same-origin", "content-type": "application/json", "cf-connecting-ip": "203.0.113.9", ...headers },
});
const ask = JSON.stringify({ url: role + "?utm_source=x" });

test("a signed-in poster's link is read once, without tracking, and answered privately", async () => {
  const { deps, read, charged } = server();
  const response = await importRequest(request(ask), deps);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control")!, /private, no-store/);
  assert.deepEqual(await response.json(), {
    ok: true, url: role,
    job: { title: "Software Engineer", company: "Ramp", companyUrl: "https://ramp.com" },
  });
  assert.deepEqual(read, [role]);
  assert.deepEqual(charged, ["import-account:poster-1", "import-ip:203.0.113.9"]);
});

test("other callers, preview and anything beyond the address are refused before a read", async () => {
  const cases: [number, Request, Partial<Deps>?][] = [
    [403, request(ask), { preview: true }],
    [403, request(ask, { origin: "https://elsewhere.example" })],
    [403, request(ask, { "sec-fetch-site": "cross-site" })],
    [401, request(ask), { user: async () => null }],
    [401, request(ask), { user: async () => ({ id: "guest-1", is_anonymous: true }) }],
    [415, request(ask, { "content-type": "text/plain" })],
    [400, request(JSON.stringify({ url: role, notes: "private" }))],
    [413, request(JSON.stringify({ url: role + "?q=" + "a".repeat(5000) }))],
    [429, request(ask), { charge: async () => { throw new Error("RATE_LIMIT"); } }],
    [503, request(ask), { charge: async () => { throw new Error("connection lost"); } }],
  ];
  for (const [status, req, change] of cases) {
    const { deps, read } = server(change);
    assert.equal((await importRequest(req, deps)).status, status, String(status));
    assert.deepEqual(read, []);
  }
});

test("a private address is neither charged nor read", async () => {
  const { deps, read, charged } = server();
  const response = await importRequest(request(JSON.stringify({ url: "https://192.168.0.1/job" })), deps);
  assert.deepEqual(await response.json(), { ok: false, reason: "invalid-link" });
  assert.deepEqual([read, charged], [[], []]);
});

test("a curated employer counts only when exactly one matches by name or careers address", () => {
  const titled = { title: "Engineer" };
  assert.equal(curated(titled, role, [ramp]).company, "Ramp");
  assert.equal(curated(titled, ashbyUrl(engineer).replace("/ramp/", "/rampart/"), [ramp]).company, undefined);
  assert.equal(curated(titled, role, [ramp, { ...ramp, name: "Ramp Labs" }]).company, undefined);
  // A shared host's root names nobody.
  assert.equal(curated(titled, role, [{ ...ramp, careersUrl: "https://jobs.ashbyhq.com/" }]).company, undefined);
  assert.equal(curated({ ...titled, company: "Other" }, role, [ramp]).companyUrl, undefined);
  assert.equal(curated({ ...titled, company: "ramp", companyUrl: "https://ramp.com/careers" }, role, [ramp]).companyUrl, "https://ramp.com/careers");
});

// The real reader over recorded pages, so what is charged follows what it contacts.
function reading(routes: Parameters<typeof web>[0], spent = "") {
  const { get, asked } = web(routes);
  const charged: [string, number][] = [];
  const { deps } = server({
    charge: async scopes => {
      if (scopes.some(([scope]) => scope.startsWith(spent) && spent)) throw new Error("RATE_LIMIT");
      charged.push(...scopes.map(([scope, max]) => [scope, max] as [string, number]));
    },
    read: (link, admit) => importJobWith(link, { get, ...deployed, admit }),
  });
  return { deps, asked, charged };
}
const careers = "https://careers.example.org/jobs/8144196";
const redirected = {
  [careers]: () => new Response(null, { status: 302, headers: { location: stripeUrl } }),
  [stripeUrl]: html(stripe),
};
const careersAsk = JSON.stringify({ url: careers });

test("the account, the client IP and each site contacted have their own limit", async () => {
  const { deps, charged } = reading(redirected);
  await importRequest(request(careersAsk), deps);
  assert.deepEqual(charged, [
    ["import-account:poster-1", 20], ["import-ip:203.0.113.9", 40],
    ["import-host:careers.example.org", 200], ["import-host:stripe.com", 200],
  ]);
  for (const spent of ["import-account:", "import-ip:"]) {
    const limited = reading(redirected, spent);
    assert.equal((await importRequest(request(careersAsk), limited.deps)).status, 429, spent);
    assert.deepEqual(limited.asked, []);
  }
});

test("a spent site reached through a redirect or a provider API is never contacted", async () => {
  const hop = reading(redirected, "import-host:stripe.com");
  const answer = await importRequest(request(careersAsk), hop.deps);
  assert.deepEqual([answer.status, await answer.json()], [429, { ok: false, reason: "limited" }]);
  assert.ok(hop.asked.every(url => new URL(url).hostname === "careers.example.org"));
  const provider = { [ashbyApi]: json(ashby), [ashbyUrl(engineer)]: pageDown };
  const api = reading(provider, "import-host:api.ashbyhq.com");
  assert.equal((await importRequest(request(ask), api.deps)).status, 429);
  assert.deepEqual(api.asked, []);
  // The role page that would name the employer is a second site, and its refusal is not an unread page.
  const named = reading(provider, "import-host:jobs.ashbyhq.com");
  assert.equal((await importRequest(request(ask), named.deps)).status, 429);
  assert.deepEqual(named.asked, [ashbyApi]);
});
