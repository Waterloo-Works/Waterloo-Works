// Intent: a pasted link is hostile input. Public network access only, site rules honored, bounded work.
import assert from "node:assert/strict";
import { test } from "node:test";
import { processorTime } from "./fixtures/cost.ts";
import { importJobWith } from "./importJob.ts";
import { checkLink } from "./jobLink.ts";
import { descriptionMarkdown } from "./parse.ts";
import { robotsAllows } from "./publicFetch.ts";
import {
  fixture, lever, greenhouse, ashby, leverUrl, greenhouseUrl, stripeUrl, ashbyUrl, engineer, json, html,
  status, pageDown, deployed, read, job, reason, leverApi, greenhouseApi, ashbyApi, stripe, posting, page,
  plainPage, roleBody,
} from "./fixtures/web.ts";

test("only plain public HTTPS addresses pass, without tracking", () => {
  for (const bad of ["http://example.com/job", "https://127.0.0.1/job", "https://2130706433/", "https://0x7f.1/", "https://[::1]/",
    "https://localhost/job", "https://printer.local/job", "https://db.internal/", "https://user:pw@example.com/job",
    "https://@example.com/job", "https://example.com:443/job", "https://example.com:8443/", "https://exam%70le.com/",
    "https://example.com./job", "https://intranet/job", "https://waterloo.app/jobs/1", "https://preview.waterloo.app/x",
    "https://x.workers.dev/", "https://auth.waterloo.works/", "https://abc.supabase.co/", "https://example.com/job?token=abc",
    "https://example.com/job#access_token=abc", "https://example.com/job?x=eyJhbGciOiJIUzI1NiJ9.e30.x",
    "https://example.com/a b", "https://example.com\\@evil.com", "file:///etc/passwd", "https:///job", null]) {
    assert.equal(checkLink(bad), undefined, String(bad));
  }
  assert.equal(checkLink("https://example.com/jobs?id=7&utm_source=x&gclid=1&ref=waterloo.app#top")?.href,
    "https://example.com/jobs?id=7");
});

test("pages follow two checked redirects and no more; APIs follow none", async () => {
  const hop = (to: string) => status(302, { location: to });
  const a = "https://stripe.com/a", b = "https://stripe.com/b";
  assert.equal((await job(a, { [a]: hop("/b"), [b]: hop(stripeUrl), [stripeUrl]: html(stripe) })).source.url, stripeUrl);
  assert.equal(await reason(a, { [a]: hop("/b"), [b]: hop("/c"), "https://stripe.com/c": hop(stripeUrl), [stripeUrl]: html(stripe) }), "unreadable");
  for (const target of ["https://127.0.0.1/", "http://stripe.com/b", "https://waterloo.app/", "https://stripe.com/b?session=1"]) {
    const { asked, result } = await read(a, { [a]: hop(target) });
    assert.equal(result.ok ? "read" : result.reason, "denied");
    assert.deepEqual(asked, ["https://stripe.com/robots.txt", a]);
  }
  const other = "https://stripe.com/careers/listing/other/9999999";
  assert.equal(await reason(other, { [other]: hop(stripeUrl), [stripeUrl]: html(stripe) }), "mismatch");
  const { asked } = await read(leverUrl, { [leverApi]: hop("https://example.com/"), [leverUrl]: html(fixture("lever-page.html")) });
  assert.ok(!asked.includes("https://example.com/"));
});

test("robots rules and refusing sites are honored", async () => {
  const robots = (text: string) => () => new Response(text, { headers: { "content-type": "text/plain" } });
  const { asked, result } = await read(stripeUrl, {
    "https://stripe.com/robots.txt": robots("User-agent: *\nDisallow: /careers/"), [stripeUrl]: html(stripe),
  });
  assert.equal(result.ok ? "read" : result.reason, "denied");
  assert.deepEqual(asked, ["https://stripe.com/robots.txt"]);
  assert.equal(await reason(stripeUrl, { "https://stripe.com/robots.txt": status(503), [stripeUrl]: html(stripe) }), "denied");
  assert.equal(await reason(stripeUrl, { [stripeUrl]: status(403) }), "denied");
  assert.equal(await reason(stripeUrl, { [stripeUrl]: () => new Response("<p>", { headers: { "content-type": "text/html", "cf-mitigated": "challenge" } }) }), "denied");
  assert.equal(robotsAllows("User-agent: *\nDisallow: /\n\nUser-agent: WaterlooJobImport\nDisallow: /private", "/jobs/1"), true);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /*.pdf$\nDisallow: /jobs\nAllow: /jobs/1", "/jobs/1"), true);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /*.pdf$", "/a/b.pdf"), false);
});

test("outside a guarded deployed Worker nothing is fetched", async () => {
  const refused = async () => new Response("error code: 1003", { status: 403 });
  const { userAgent, capability } = deployed;
  // Local workerd shares the deployed user agent, so only the secret tells them apart.
  const cases: [string | undefined, string | undefined, () => Promise<Response>, number][] = [
    ["Node.js/22", capability, refused, 0],
    [userAgent, undefined, refused, 0],
    [userAgent, "true", refused, 0],
    [userAgent, capability, async () => new Response("local server", { status: 200 }), 1],
    [userAgent, capability, async () => { throw Error("connection refused"); }, 1],
  ];
  for (const [agent, secret, answer, calls] of cases) {
    let count = 0;
    const result = await importJobWith(stripeUrl, { userAgent: agent, capability: secret, get: () => { count++; return answer(); } });
    assert.deepEqual(result, { ok: false, reason: "unavailable-here" });
    assert.equal(count, calls);
  }
});

test("only the Ashby board vouches for an Ashby role, however the link arrives", async () => {
  const rolePage = html(fixture("stripe-page.html"));
  for (const board of [status(500), () => new Response("{}" + " ".repeat(8_000_000), { headers: { "content-type": "application/json" } })]) {
    const { asked, result } = await read(ashbyUrl(engineer), { [ashbyApi]: board, [ashbyUrl(engineer)]: rolePage });
    assert.equal(result.ok, false);
    assert.deepEqual(asked, [ashbyApi]);
  }
  // A board that is gone leaves the role unverified, not closed.
  const { asked, result } = await read(ashbyUrl(engineer), { [ashbyApi]: status(404), [ashbyUrl(engineer)]: rolePage });
  assert.equal(result.ok ? "read" : result.reason, "unreadable");
  assert.deepEqual(asked, [ashbyApi]);
  const short = "https://stripe.com/a";
  const redirected = { [short]: status(302, { location: ashbyUrl(engineer) }), [ashbyUrl(engineer)]: rolePage };
  assert.equal(await reason(short, { ...redirected, [ashbyApi]: json({ jobs: [] }) }), "unlisted");
  assert.equal(await reason("https://jobs.ashbyhq.com/ramp", { "https://jobs.ashbyhq.com/ramp": rolePage }), "not-one-job");
});

test("a redirect may not change the employer or lengthen the role ID", async () => {
  // A declared canonical address would refuse these first, so the pages carry none.
  const bare = (body: string) => body.replace(/<link[^>]*rel="canonical"[^>]*>|<meta[^>]*property="og:url"[^>]*>/g, "");
  const fallback = html(bare(fixture("greenhouse-page.html")));
  for (const target of ["https://job-boards.greenhouse.io/other/jobs/4461450008", "https://careers.example.com/jobs/44614500089"]) {
    const routes = { [greenhouseApi]: status(500), [greenhouseUrl]: status(302, { location: target }), [target]: fallback };
    assert.equal(await reason(greenhouseUrl, routes), "mismatch", target);
  }
  const longer = "https://stripe.com/careers/listing/ai-engineer/81441960";
  assert.equal(await reason(stripeUrl, { [stripeUrl]: status(302, { location: longer }), [longer]: html(bare(stripe)) }), "mismatch");
});

test("a role page that contradicts the API record rejects the role", async () => {
  const own = fixture("lever-page.html");
  const api = { [leverApi]: json(lever) };
  const other = own.replaceAll("Customer Success Manager", "Warehouse Lead");
  assert.equal(await reason(leverUrl, { ...api, [leverUrl]: html(other) }), "mismatch");
  const shut = own.replace(/<body[^>]*>/, "$&<p>This job is closed</p>");
  assert.equal(await reason(leverUrl, { ...api, [leverUrl]: html(shut) }), "closed");
  assert.equal(await reason(leverUrl, { ...api, [leverUrl]: pageDown }), "read");
});

test("the visible headline and a whole-word employer name must match the posting", () => {
  const renamed = stripe.replace(/(<h1[^>]*>)AI Engineer/, "$1Staff AI Engineer");
  assert.throws(() => page(renamed), { reason: "mismatch" });
  // "Rip" occurs inside "Stripe".
  assert.throws(() => page(posting({ hiringOrganization: { name: "Rip" } })), { reason: "mismatch" });
});

test("a closing notice or a password wall wins over job markup", () => {
  assert.throws(() => page(stripe.replace("<main>", "<main><p>This job is closed</p>")), { reason: "closed" });
  assert.throws(() => page(stripe.replace("<main>", "<main><input type='password'>")), { reason: "denied" });
});

test("a short index of named roles is not one job", () => {
  const link = "https://example.org/careers";
  const cards = "<a href='/careers/roles/data-analyst'>Analyst</a><a href='/jobs/product-designer'>Designer</a>";
  assert.throws(() => page(plainPage(roleBody + cards), link), { reason: "not-one-job" });
  const titled = plainPage(roleBody).replaceAll("Firmware Intern", "Careers at Acme").replace(" | Example</title>", "</title>");
  assert.throws(() => page(titled, link), { reason: "not-one-job" });
});

test("job markup that cannot all be searched is refused", () => {
  const script = (body: string) => stripe.replace("</head>", "<script type='application/ld+json'>" + body + "</script></head>");
  const role = JSON.stringify({ "@type": "JobPosting", title: "Other role" });
  assert.throws(() => page(script('"' + "x".repeat(500_001) + '"')), { reason: "too-large" });
  assert.throws(() => page(script(JSON.stringify(Array.from({ length: 6_000 }, () => ({}))))), { reason: "too-large" });
  assert.throws(() => page(script(role.slice(0, -1))), { reason: "too-large" });
  assert.throws(() => page(script('{"mainEntity":{"about":' + role + "}}")), { reason: "mismatch" });
});

test("credential parameters are refused however they are spelled", () => {
  for (const name of ["api-key", "api_key", "auth_token", "clientSecret", "X-Amz-Signature", "Access-Token"]) {
    assert.equal(checkLink("https://example.com/job?" + name + "=abc"), undefined, name);
  }
  assert.ok(checkLink("https://example.com/job?keyword=firmware&gh_jid=1"));
});

test("contact details are stripped from every suggestion", async () => {
  const link = "https://example.org/jobs/firmware";
  const body = plainPage(roleBody + "<p>Call +1 (415) 555-0134 or jane (at) example (dot) com or sam at example dot org.</p>");
  const { description } = (await job(link, { [link]: html(body) })).job;
  assert.doesNotMatch(description!, /555|jane|sam at|dot/);
  const categories = { ...lever.categories, location: "Atlanta, call 415-555-0134" };
  const found = await job(leverUrl, { [leverApi]: json({ ...lever, categories }), [leverUrl]: pageDown });
  assert.equal(found.job.location, undefined);
  // A spaced "@" followed by a sentence is prose.
  const prose = { ...lever.categories, location: "Atlanta @ Midtown. Hybrid" };
  const kept = await job(leverUrl, { [leverApi]: json({ ...lever, categories: prose }), [leverUrl]: pageDown });
  assert.equal(kept.job.location, "Atlanta @ Midtown. Hybrid");
});

test("Greenhouse pay needs whole cents and a period that describes base pay", async () => {
  const role = { ...greenhouse, title: "Software Engineer" };
  const range = greenhouse.pay_input_ranges[0];
  for (const change of [{ min_cents: "3500" }, { title: "Salary", blurb: "Eligible for an annual bonus." }]) {
    const data = { ...role, pay_input_ranges: [{ ...range, ...change }] };
    assert.equal((await job(greenhouseUrl, { [greenhouseApi]: json(data) })).job.cash, undefined, JSON.stringify(change));
  }
});

test("a profile link is the company website only when its host names the employer", () => {
  const website = (organization: object) => page(posting({ hiringOrganization: { name: "Stripe", ...organization } })).companyUrl;
  assert.equal(website({ sameAs: "https://en.wikipedia.org/wiki/Stripe,_Inc." }), undefined);
  assert.equal(website({ sameAs: ["https://news.example.com/stripe", "https://www.stripe.com/"] }), "https://www.stripe.com/");
  assert.equal(website({ sameAs: "https://news.example.com/", url: "https://stripe.com/" }), "https://stripe.com/");
});

test("robots rules apply however long or encoded, and a challenged rules file denies", async () => {
  const long = "/careers/" + "a".repeat(600);
  assert.equal(robotsAllows("User-agent: *\n" + "Allow: /x\n".repeat(5_000) + "Disallow: /jobs", "/jobs/1"), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow: " + long, long), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /%6Aobs", "/jobs/1"), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /jobs", "/%6Aobs/1"), false);
  for (const refusal of [status(403), status(404, { "cf-mitigated": "challenge" })]) {
    assert.equal(await reason(stripeUrl, { "https://stripe.com/robots.txt": refusal, [stripeUrl]: html(stripe) }), "denied");
  }
});

test("a saved listing keeps the whole of a long description line", () => {
  assert.match(descriptionMarkdown("<p>" + "word ".repeat(3_000) + "closing line</p>"), /closing line$/);
});

test("provider records stop at their size limits, counted after decoding", async () => {
  // A declared length stands for the compressed size, which is not what the limit counts.
  const padded = (data: unknown, size: number) => () => new Response(JSON.stringify(data) + " ".repeat(size),
    { headers: { "content-type": "application/json", "content-length": "100" } });
  const fallback = html(fixture("greenhouse-page.html"));
  const over = await job(greenhouseUrl, { [greenhouseApi]: padded(greenhouse, 1_000_000), [greenhouseUrl]: fallback });
  assert.equal(over.source.fields.title, "page-text");
  const role = { [ashbyUrl(engineer)]: pageDown };
  assert.equal(await reason(ashbyUrl(engineer), { ...role, [ashbyApi]: padded(ashby, 2_000_000) }), "read");
  assert.equal(await reason(ashbyUrl(engineer), { ...role, [ashbyApi]: padded(ashby, 8_000_000) }), "too-large");
});

test("oversized, stalled and slow responses stop inside the limits", async () => {
  assert.equal(await reason(stripeUrl, { [stripeUrl]: html(stripe + " ".repeat(1_000_000)) }), "too-large");
  const stalled = () => new Response(new ReadableStream({ start: c => c.enqueue(new TextEncoder().encode("<html>")) }),
    { headers: { "content-type": "text/html" } });
  // A live socket keeps the process running; this stand-in stream has none.
  const socket = setInterval(() => {}, 1_000);
  try { assert.equal(await reason(stripeUrl, { [stripeUrl]: stalled }, 50), "timeout"); }
  finally { clearInterval(socket); }
});

// Measured against ordinary text of the same length, so a slow processor lengthens both. Rescanning costs these inputs
// over 20 times as much. The ordinary text needs the same word lengths too: one unbroken word costs several times its
// length in short words.
function assertNoRescan(hostile: () => unknown, ordinary: () => unknown) {
  const allowed = 8 * processorTime(ordinary, 60), spent = processorTime(hostile, 60);
  assert.ok(spent < allowed, `${spent} ms of processor time, over the ${allowed} ms allowed`);
}

test("pages built to stall the parser are refused before the slow work", () => {
  const attributes = Array.from({ length: 150_000 }, (_, i) => "a" + i).join(" ");
  for (const body of ["<div>".repeat(19_000), "<p " + attributes + ">", "<svg><style><p " + attributes + ">", "<br>".repeat(30_000),
    Array.from({ length: 4_000 }, (_, i) => "<b id=" + i + ">").join("") + "<p>x</p>".repeat(4_000)]) {
    assert.throws(() => page(body), { reason: "too-large" });
  }
  // The same limits cover a description carried inside JSON, where the page scan cannot see its tags.
  const inside = page(posting({ description: "<p " + attributes.slice(0, 150_000) + ">Role</p>" }));
  assert.equal(inside.description, undefined);
  // The page's own address once its slashes are trimmed, so only the length limit makes it a mismatch.
  const long = "https://example.org/jobs/firmware" + "/".repeat(150_000);
  const linked = plainPage(roleBody).replace("<head>", "<head><link rel='canonical' href='" + long + "'>");
  assert.throws(() => page(linked, "https://example.org/jobs/firmware"), { reason: "mismatch" });
});

test("text that never closes its links or tags is read in one pass", () => {
  const described = (text: string) =>
    page(plainPage(roleBody + "<p>" + text + "</p>"), "https://example.org/jobs/firmware").description!;
  assertNoRescan(() => assert.ok(described("[a](".repeat(800_000)).length < 40_001), () => described("[a] ".repeat(800_000)));
  assertNoRescan(() => assert.equal(descriptionMarkdown("<a".repeat(80_000), true), ""),
    () => descriptionMarkdown("aa".repeat(80_000), true));
});

test("a link keeps its label and none of its destination, brackets included", () => {
  const saved = descriptionMarkdown("<p>See [Details](/jobs/[id]?token=private) and ![Logo](/img/[v].png) here.</p>");
  assert.equal(saved, "See Details and Logo here.");
});

test("a redirect keeps the tenant and the whole ID whatever query follows", async () => {
  const bare = (body: string) => body.replace(/<link[^>]*rel="canonical"[^>]*>|<meta[^>]*property="og:url"[^>]*>/g, "");
  const elsewhere = html(bare(fixture("greenhouse-page.html")));
  const other = "https://job-boards.greenhouse.io/other/jobs/4461450008?lang=en";
  const routes = { [greenhouseApi]: status(500), [greenhouseUrl]: status(302, { location: other }), [other]: elsewhere };
  assert.equal(await reason(greenhouseUrl + "?lang=en", routes), "mismatch");
  const from = "https://stripe.com/roles/12345678-aaaa-4bbb-8ccc-abcdefabcde1";
  const to = "https://stripe.com/roles/12345678-aaaa-4bbb-8ccc-abcdefabcde2";
  assert.equal(await reason(from, { [from]: status(302, { location: to }), [to]: html(plainPage(roleBody)) }), "mismatch");
});

test("a provider's refusal stands, whether its role link carries a query or is reached by a redirect", async () => {
  const short = "https://stripe.com/a";
  for (const [link, api] of [[leverUrl, leverApi], [greenhouseUrl, greenhouseApi]]) {
    const queried = link + "?lang=en";
    const rolePages = { [link]: html(stripe), [queried]: html(stripe), [short]: status(302, { location: queried }) };
    for (const [code, expected] of [[404, "closed"], [403, "denied"]] as const) {
      const direct = await read(queried, { ...rolePages, [api]: status(code) });
      assert.equal(direct.result.ok ? "read" : direct.result.reason, expected, queried);
      assert.deepEqual(direct.asked, [api]);
      assert.equal(await reason(short, { ...rolePages, [api]: status(code) }), expected, link);
    }
  }
});

test("the first redirect to a provider's role is answered by its API, wherever that role's page leads", async () => {
  const short = "https://stripe.com/a";
  const hop = (to: string) => status(302, { location: to });
  const own = "https://careers.example.com/openings";
  const roles = [[leverUrl, leverApi, status(403), "denied"], [greenhouseUrl, greenhouseApi, status(404), "closed"],
    [ashbyUrl(engineer), ashbyApi, json({ jobs: [] }), "unlisted"]] as const;
  for (const [role, api, answer, expected] of roles) {
    const routes = { [short]: hop(role), [role]: hop(own), [own]: html(stripe), [api]: answer };
    const { asked, result } = await read(short, routes);
    assert.equal(result.ok ? "read" : result.reason, expected, role);
    assert.deepEqual(asked, ["https://stripe.com/robots.txt", short, api]);
  }
  // One redirect reached the role, so its page has one left.
  const moved = "https://careers.example.com/jobs?gh_jid=4461450008", again = moved + "&page=2";
  const gap = { [short]: hop(greenhouseUrl), [greenhouseApi]: status(500) };
  const fallback = html(plainPage(roleBody));
  assert.equal(await reason(short, { ...gap, [greenhouseUrl]: hop(moved), [moved]: fallback }), "read");
  assert.equal(await reason(short, { ...gap, [greenhouseUrl]: hop(moved), [moved]: hop(again), [again]: fallback }), "unreadable");
});

test("a blocked role page or a challenged API refuses the role", async () => {
  const wall = fixture("lever-page.html").replace(/<body[^>]*>/, "$&<input type='password'>");
  for (const page of [html(wall), status(403)]) {
    assert.equal(await reason(leverUrl, { [leverApi]: json(lever), [leverUrl]: page }), "denied");
  }
  const challenge = () => new Response("<p>", { headers: { "content-type": "text/html", "cf-mitigated": "challenge" } });
  const routes = { [greenhouseApi]: challenge, [greenhouseUrl]: html(fixture("greenhouse-page.html")) };
  assert.equal(await reason(greenhouseUrl, routes), "denied");
});

test("only the employer's or site's name may sit beside the role in its headline", () => {
  const headline = (text: string) => stripe.replace(/(<h1[^>]*>)AI Engineer/, "$1" + text);
  assert.equal(page(headline("AI Engineer at Stripe")).title, "AI Engineer");
  assert.throws(() => page(headline("AI Engineer - Platform")), { reason: "mismatch" });
  const empty = stripe.replace(/<body[^>]*>[\s\S]*<\/body>/, "<body></body>");
  assert.throws(() => page(empty), { reason: "mismatch" });
});

test("a page drawn by scripts may still name the employer of a role the API listed", async () => {
  const blank = fixture("lever-page.html").replace(/<body[^>]*>[\s\S]*<\/body>/, "<body></body>");
  const found = await job(leverUrl, { [leverApi]: json(lever), [leverUrl]: html(blank) });
  assert.equal(found.job.company, "Lever Demo 2");
});

test("a second posting nested inside the first is counted", () => {
  const inner = { "@type": "JobPosting", title: "Other role" };
  assert.throws(() => page(posting({ isSimilarTo: inner })), { reason: "mismatch" });
});

test("a website's domain is the employer's name, and reference sites are never one", () => {
  const website = (organization: object) => page(posting({ hiringOrganization: { name: "Stripe", ...organization } })).companyUrl;
  for (const sameAs of ["https://rip.example.org/", "https://stripe.example.org/", "https://ripe.net/"]) {
    assert.equal(website({ sameAs }), undefined, sameAs);
  }
  for (const url of ["https://en.wikipedia.org/wiki/Stripe", "https://www.wikidata.org/wiki/Q1"]) {
    assert.equal(website({ url }), undefined, url);
  }
  assert.equal(website({ sameAs: "https://stripe.co.uk/" }), "https://stripe.co.uk/");
});

test("robots rules written in plain letters match encoded addresses", () => {
  assert.equal(robotsAllows("User-agent: *\nDisallow: /carri\u00e8res/", "/carri%C3%A8res/1"), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /carri%c3%a8res/", "/carri\u00e8res/1"), false);
});

const intern = "https://www.ycombinator.com/companies/revyl/jobs/d5wDFIK-gtm-intern";
const internPage = fixture("yc-intern-page.html");
const shownPay = (says: string) => internPage.replace("$5K - $10K / monthly", says);
const yearly = { min: "5000", max: "10000", currency: "USD", period: "YEAR" };

test("pay is left out when the page states another period than its job data", () => {
  for (const says of ["$5K - $10K / monthly", "$5K - $10K per month", "$5K - $10K a week", "USD 5,000–10,000 per month",
    "CAD 5,000 to CAD 10,000 monthly", "5,000 - 10,000 USD per month", "Monthly salary: $5,000 - $10,000"]) {
    assert.equal(page(shownPay(says), intern).cash, undefined, says);
  }
  for (const says of ["$5K - $10K / year", "USD 5,000–10,000 annually", "$5K - $10K"]) {
    assert.deepEqual(page(shownPay(says), intern).cash, yearly, says);
  }
});

// Nothing tells a benefit from pay, or one row from the next, so no period beside them is ever guessed.
test("another period close to pay leaves pay out, whatever row or benefit states it", () => {
  const row = (text: string) => `</span></div><p>${text}</p><div><span>`;
  for (const says of ["$5K - $10K<br>per month", "$5K - $10K" + row("/ monthly"), "$5K - $10K / year. Phone allowance: $50/month",
    "$5K - $10K / year" + row("Monthly phone allowance included"), "Monthly salary" + row("$5,000 - $10,000"),
    "$5K - $10K / year" + row("$400 per day"), "$5K - $10K / year" + row("$400 a day"),
    "$5K - $10K / year" + row("$400/day"), "$5K - $10K / year" + row("Day rate: $400"),
    "$5K - $10K" + row("Base pay: 400 dollars a day"), "$5K - $10K" + row("$400+ a day")]) {
    assert.equal(page(shownPay(says), intern).cash, undefined, says);
  }
  assert.deepEqual(page(shownPay("$5K - $10K / year" + row("Annual learning budget")), intern).cash, yearly);
});

test("daily and every day in ordinary prose are not a pay period", () => {
  // Wording from a live Stripe role page whose job data states correct yearly pay.
  const prose = ["how Solutions Architects work every day", "You'll ship code daily.", "people you can see using your work every day",
    "Spend a day with our customers."];
  for (const says of prose) {
    assert.deepEqual(page(shownPay(`$5K - $10K / year</span></div><p>${says}</p><div><span>`), intern).cash, yearly, says);
  }
});

// The role's own text, well below the pay in its heading.
const about = "Our customers run clinics across the country, and you will work with them from your first morning here. ";
const below = (says: string, data = internPage) => data.replace("$5K - $10K / monthly", "$5K - $10K")
  .replace("</main>", `<p>${about}</p><p>${says}</p><p>${about}</p></main>`);

test("a deadline, a schedule or a count in ordinary prose keeps the yearly pay", () => {
  // Most are from live Y Combinator pages whose job data states correct yearly pay.
  for (const says of ["When there is a strong fit, we extend an offer within a week of the final conversation.",
    "Lapel works in person in San Francisco, five days a week, at our office on Market Street.",
    "We have one quick weekly eng sync.", "Own the monthly product newsletters.", "We're in-person 5 days/week.",
    "This role requires travel 10-15 business days per quarter.", "We process tens of millions of messages per hour.",
    "High-volume outbound: 100+ calls a day to warm prospects.", "In 2026 we began hosting monthly dinners.",
    "You get health cover, a 401k and weekly team lunches."]) {
    assert.deepEqual(page(below(says), intern).cash, yearly, says);
  }
});

test("pay by another period is found anywhere in the role's text", () => {
  for (const says of ["You are paid weekly.", "We offer $5K–$8K per month.", "We offer 25 per hour.", "We offer 400 a day.",
    "This is an hourly position.", "Monthly: 5000 to 8000.", "Salary is set by experience, location and the skills you bring, and is monthly.",
    "We offer 5,000 to 8,000, depending on your experience and where you live, each month.",
    "We extend an offer within a week. The stipend is monthly."]) {
    assert.equal(page(below(says), intern).cash, undefined, says);
  }
});

test("job data that is already doubtful gives no pay beside any other period", () => {
  const says = "We extend an offer within a week of the final conversation.";
  // Both from live pages: rupees that the data calls US dollars, and thousands written without their zeros.
  assert.equal(page(below(says).replace("$5K - $10K", "₹5K - ₹10K INR"), intern).cash, undefined);
  assert.equal(page(below(says, internPage.replace('"minValue": 5000, "maxValue": 10000', '"minValue": 190, "maxValue": 260')), intern).cash, undefined);
});

// None of these names another pay period, so only the currency can leave pay out.
test("pay shown in another currency than its job data is left out", () => {
  for (const says of ["₹5K - ₹10K INR", "€5K - €10K EUR", "£5K - £10K GBP", "$5K - $10K CAD", "£5,000–£10,000", "CA$5,000 to CA$10,000",
    "5,000 - 10,000 EUR per year", "$5,000 - $10,000 per year (CAD)", "CAD $5K - $10K", "Rs. 4,00,000 - 8,00,000", "Up to 25 LPA",
    "PKR 5K - PKR 10K", "LKR 5,000", "NPR 5,000", "RS 5,000 - 10,000", "12 - 18 lpa", "12 LAKHS",
    "£4K - £8K", "5K to £10K", "5.000 - 10.000 €", "£4K - £8K</span><p>Signing bonus: $5K</p><span>",
    "£4K - £8K</span><p>We raised $1M.</p><span>",
    "$5K - $10K</span><p>Base salary: CAD 5,000 to 10,000</p><span>"]) {
    assert.equal(page(shownPay(says), intern).cash, undefined, says);
  }
  // Money raised can round to the same figures as the pay above it.
  for (const raised of ["$1M", "US$1M"]) {
    const rupees = shownPay(`₹1M - ₹1.5M INR</span><p>We have raised ${raised} so far.</p><span>`)
      .replace('"minValue": 5000, "maxValue": 10000', '"minValue": 1000000, "maxValue": 1500000');
    assert.equal(page(rupees, intern).cash, undefined, raised);
  }
  const canadian = (says: string) => page(shownPay(says).replace('"currency": "USD"', '"currency": "CAD"'), intern).cash;
  assert.equal(canadian("US$5K - US$10K"), undefined);
  assert.deepEqual(canadian("$5K - $10K CAD"), { ...yearly, currency: "CAD" });
});

test("pay the page shows in its data's currency stays beside other amounts in another one", () => {
  for (const says of ["We raised €5M last year.", "You will run £1m+ of ad spend.", "In London this role pays £4,000 to £8,000.",
    "In Toronto it pays $7K - $14K CAD.", "Family insurance: 5 Lakhs of cover.", "You own a €5K - €10K budget.",
    "Relocation help: up to $5K CAD.",
    "We pay $5K - $10K USD, or $5K - $10K CAD in Canada.", `We raised €5M last year. ${about}Our office is open five days a week.`]) {
    assert.deepEqual(page(below(says), intern).cash, yearly, says);
  }
  assert.deepEqual(page(shownPay("You can lift 50 pounds."), intern).cash, yearly);
  assert.deepEqual(page(shownPay("CA$5K - CA$10K, or US$5K - US$10K in the US"), intern).cash, yearly);
  assert.deepEqual(page(below("We raised €5M.").replace("$5K - $10K", "$5-10K"), intern).cash, yearly);
  // A shortened figure stands for the exact one in the data.
  const exact = internPage.replace('"minValue": 5000, "maxValue": 10000', '"minValue": 172600, "maxValue": 1250000');
  assert.deepEqual(page(below("We raised €5M.", exact).replace("$5K - $10K", "$173K - $1.25M USD"), intern).cash,
    { ...yearly, min: "172600", max: "1250000" });
});

test("a yearly figure under 1,000 is not suggested, from a page or a provider", async () => {
  const stated = (min: number, max: number) => page(shownPay(`$${min} - $${max}`)
    .replace('"minValue": 5000, "maxValue": 10000', `"minValue": ${min}, "maxValue": ${max}`), intern).cash;
  assert.equal(stated(190, 260), undefined);
  assert.equal(stated(120, 160_000), undefined);
  assert.deepEqual(stated(1_000, 2_000), { ...yearly, min: "1000", max: "2000" });
  const leverPay = async (interval: string) => {
    const salaryRange = { ...lever.salaryRange, min: 85, max: 175, interval };
    return (await job(leverUrl, { [leverApi]: json({ ...lever, salaryRange }), [leverUrl]: pageDown })).job.cash;
  };
  assert.equal(await leverPay("per-year-salary"), undefined);
  assert.deepEqual(await leverPay("per-hour-wage"), { min: "85", max: "175", currency: "USD", period: "HOUR" });
  const pay_input_ranges = [{ ...greenhouse.pay_input_ranges[0], min_cents: 22_200, max_cents: 29_000 }];
  const role = { ...greenhouse, title: "Software Engineer", pay_input_ranges };
  assert.equal((await job(greenhouseUrl, { [greenhouseApi]: json(role) })).job.cash, undefined);
  const components = [{ compensationType: "Salary", interval: "1 YEAR", currencyCode: "USD", minValue: 81, maxValue: 87 }];
  const row = { ...ashby.jobs.find((j: { id: string }) => j.id === engineer), compensation: { compensationTiers: [{ components }] } };
  assert.equal((await job(ashbyUrl(engineer), { [ashbyApi]: json({ jobs: [row] }), [ashbyUrl(engineer)]: pageDown })).job.cash, undefined);
});

test("hourly pay stays when the page states only hours, and goes when it also states a month", () => {
  const hourly = (says: string) => page(shownPay(says)
    .replace('"unitText": "YEAR", "minValue": 5000, "maxValue": 10000', '"unitText": "HOUR", "value": 25'), intern).cash;
  assert.deepEqual(hourly("$25 an hour"), { min: "25", max: "25", currency: "USD", period: "HOUR" });
  assert.equal(hourly("$25/hour. Phone allowance $25/month"), undefined);
  assert.deepEqual(hourly("$25 an hour</span><p>" + about + "You have a year of experience.</p><span>"), hourly("$25 an hour"));
});

test("a provider page standing in for its API leaves contradicted pay out", async () => {
  const salary = { currency: "USD", value: { unitText: "YEAR", minValue: 5000, maxValue: 10000 } };
  const listed = fixture("lever-page.html").replace('"@type"', `"baseSalary": ${JSON.stringify(salary)}, "@type"`);
  for (const [says, cash] of [["USD 5,000–10,000 per year", yearly], ["USD 5,000–10,000 per month", undefined]] as const) {
    const shown = listed.replace("</body>", `<p>${says}</p></body>`);
    const found = await job(leverUrl, { [leverApi]: status(500), [leverUrl]: html(shown) });
    assert.deepEqual(found.job.cash, cash, says);
  }
});
