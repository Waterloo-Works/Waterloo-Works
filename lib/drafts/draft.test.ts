import test from "node:test";
import { strict as assert } from "node:assert";
import { authorize, checkDraft, isDuplicate, readReply, type Access } from "./policy.ts";
import { validateRequest } from "./handler.ts";
import { draftGuide, draftPrompt } from "./guide.ts";
import { draftURL } from "./config.ts";
import { agentMarkdown } from "../agentGuide.ts";
import { readFileSync } from "node:fs";

const companies = [
  { name: "Example Labs", website: "https://www.example.org/", careersUrl: "https://jobs.ashbyhq.com/examplelabs" },
  { name: "Another", website: "https://example.net", careersUrl: null },
];
const user = { email: "team@EXAMPLE.ORG", email_confirmed_at: "2026-05-01T00:00:00Z" };
const employer = authorize(user, false, companies);
const admin = authorize({ email: "admin@example.com" }, true, companies);
const draft = {
  company: "Example Labs", companyUrl: "https://example.org", position: "Data Engineering Intern",
  location: "Toronto, ON", employmentType: "INTERNSHIP" as const, applyUrl: "https://jobs.example.org/roles/12345",
  responsibility: "Build data quality checks for the inventory forecasting pipeline.",
  requirement: "Experience testing SQL queries against a relational database.",
};
const otherDraft = { ...draft, company: "Another", companyUrl: "https://example.net", applyUrl: "https://example.net/jobs/123" };
const invalid = (fields: object, access: Access = employer) => assert.ok("errors" in checkDraft({ ...draft, ...fields }, access));

test("a signed-in verified employer may only draft for the directory domain it controls", () => {
  assert.deepEqual(authorize(null, true, companies), { role: "guest" });
  assert.equal(authorize({ ...user, is_anonymous: true }, true, companies).role, "guest");
  assert.equal(authorize({ email: user.email }, false, companies).role, "denied");
  for (const email of ["a@uwaterloo.ca","a@gmail.com","a@dept.example.org","a@fakeexample.org","a@example.org.invalid","a@www.example.org"]) {
    assert.equal(authorize({ ...user, email }, false, companies).role, "denied");
  }
  assert.equal(authorize({ ...user, email: "a@gmail.com" }, false, [{...companies[0],website:"https://gmail.com"}]).role,"denied");
  assert.deepEqual(employer, { role: "employer", employers: [companies[0]] });
  assert.deepEqual(checkDraft(draft, employer), { draft });
  invalid(otherDraft);
  invalid({ companyUrl: "https://example.net" });
  invalid({ company: "Another" });
  invalid({ isAdmin: true });
  invalid({ postedBy: "someone", status: "APPROVED" });
  invalid({ email: "a@other.example" });
  invalid({}, { role: "guest" });
  invalid({}, { role: "denied" });
});
test("admins bypass the domain match only and still need a source", () => {
  assert.deepEqual(checkDraft(otherDraft, admin), { draft: otherDraft });
  assert.ok("draft" in checkDraft({ ...otherDraft, company: "Unlisted" }, admin));
  invalid({ companyUrl: "https://different.org" }, admin);
  invalid({ applyUrl: "https://example.org/jobs" }, admin);
  invalid({ requirement: "TBD" }, admin);
});
// A corrected reply cannot change the signed-in account or its employer, so those refusals are never offered to the AI.
test("refusals about the account or employer are marked apart from fixable fields", () => {
  const refused = (input: object, access: Access) => {
    const result = checkDraft(input, access);
    assert.ok("errors" in result);
    return result.refused === true;
  };
  assert.ok(refused(otherDraft, employer));
  assert.ok(refused(draft, { role: "denied" }));
  assert.ok(!refused({ ...draft, requirement: "TBD" }, employer));
  assert.ok(!refused({ ...draft, applyUrl: "https://example.org/careers" }, employer));
});
test("reject unrelated links, untrusted board tenants, credentials, fragments and tracking", () => {
  for (const applyUrl of ["https://example.org.evil.net/role-123","https://jobs.ashbyhq.com/other/123",
    "https://jobs.ashbyhq.com/examplelabs","https://example.org/careers","http://example.org/jobs/123",
    "https://example.org/jobs/123?q=test","https://example.org/jobs/123#key","https://a@example.org/jobs/123",
    "https://example.org/../123","https://example.org/%40token","https://127.0.0.1/job-123","data:text/html,test"]) invalid({ applyUrl });
  assert.ok("draft" in checkDraft({ ...draft, applyUrl: "https://jobs.ashbyhq.com/examplelabs/123" }, employer));
});
test("reject generic copy, contacts, markup, missing facts and duplicates", () => {
  for (const fields of [{ position: "Intern" }, { location: "Remote" }, { responsibility: "TBD" },
    { requirement: "Be a rockstar engineer who knows how to build robots" },
    { requirement: "Contact me at team@example.org for a chat." },
    { requirement: "<script>this is not valid text for this listing</script>" },
    { requirement: draft.responsibility }, { responsibility: "Repeat repeat repeat repeat repeat" }]) invalid(fields);
  assert.ok(isDuplicate(draft, [{ ...draft, contactUrl: null }]));
  assert.ok(isDuplicate(draft, [{ ...otherDraft, position: "Other", contactUrl: draft.applyUrl + "?ref=x" }]));
  assert.ok(!isDuplicate(draft, []));
});
const origin = "https://preview.waterloo.app";
function request(body: unknown = draft, headers = {}, suffix = "") {
  return new Request(origin + "/api/job-drafts" + suffix, { method: "POST",
    headers: { origin, "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body) });
}
test("every draft check reauthorizes before parsing or consulting public jobs", async () => {
  let reads = 0;
  const run = (req: Request, actor: Access = employer) => validateRequest(req, async () => actor, async () => { reads++; return false; });
  assert.equal((await run(request("bad"), { role:"guest" })).status,401);
  assert.equal((await run(request(), { role:"denied" })).status,403);
  assert.equal((await run(request(otherDraft))).status,422);
  assert.equal((await run(request(draft, { origin:"https://example.org" }))).status,403);
  assert.equal((await run(request(draft, { authorization:"Bearer synthetic" }))).status,403);
  assert.equal((await run(request(draft, { "sec-fetch-site":"cross-site" }))).status,403);
  assert.equal((await run(request(draft, {}, "?admin=true"))).status,403);
  assert.equal((await run(request("x".repeat(8193)))).status,413);
  assert.equal((await run(request("☀".repeat(3000)))).status,413);
  assert.equal((await run(request("bad"))).status,400);
  assert.equal((await run(request(draft, { "content-type":"text/plain" }))).status,415);
  const privateInput = await run(request({ ...draft, contact:"private@example.org" }));
  assert.equal(privateInput.status,422);
  assert.doesNotMatch(await privateInput.text(), /private@example|contact"/);
  assert.equal(reads,0);
  for (const role of [admin,employer]) {
    const res = await run(request(), role);
    assert.deepEqual(await res.json(), { status:"draft", draft });
    assert.match(res.headers.get("cache-control")!,/no-store/);
    assert.equal(res.headers.has("set-cookie"),false);
  }
  assert.equal(reads,2);
  assert.equal((await validateRequest(request(), async () => employer, async () => true)).status,409);
  const failed = await validateRequest(request(), async () => { throw Error("private"); }, async () => false);
  assert.equal(failed.status,503);
  assert.doesNotMatch(await failed.text(),/private/);
});
test("draft instructions contain no submission, account or request data", async () => {
  const r = draftGuide(new Request(origin+"/post-job?q=secret", { headers: { cookie:"private=secret" } }));
  assert.match(r.headers.get("content-type")!,/markdown/);
  const text = await r.text();
  assert.match(text,/responsibility/);
  assert.doesNotMatch(text,/secret|Bearer|ww_submit_|api\/v1/);
  assert.equal(await draftGuide(new Request(origin+"/post-job",{method:"HEAD"})).text(),"");
  const env = process.env.NEXT_PUBLIC_IS_PREVIEW;
  try {
    process.env.NEXT_PUBLIC_IS_PREVIEW="1";
    const guide = agentMarkdown();
    assert.match(guide,/post-job/);
    assert.doesNotMatch(guide,/dryRun|submission token|Authorization: Bearer/);
  } finally {
    if (env === undefined) delete process.env.NEXT_PUBLIC_IS_PREVIEW;
    else process.env.NEXT_PUBLIC_IS_PREVIEW=env;
  }
});
test("preview blocks legacy job mutations and never writes through the draft handler", () => {
  for (const path of ["lib/drafts/access.ts","lib/drafts/handler.ts","app/api/job-drafts/route.ts"]) {
    assert.doesNotMatch(readFileSync(path,"utf8"), /\.(create|update|upsert|delete|executeRaw|send|insert)\w*\(|fetch\(|console\./);
  }
  for (const [path, names] of [["app/actions/jobs.ts", ["postJob","updateJob","approveJob","rejectJob"]],
    ["app/api/v1/jobs/route.ts",["POST"]],["app/actions/agent-token.ts",["createListingToken"]]] as const) {
    const code=readFileSync(path,"utf8");
    for (const name of names) {
      const start=code.split("export async function "+name+"(")[1].split("export async function")[0];
      assert.match(start,/\) \{\s*if \(process.env.NEXT_PUBLIC_IS_PREVIEW === "1"\) (?:\{\s*return|throw)/);
    }
  }
});

test("a saved hiring contact is refused with the reason, and the instructions no longer offer one", async () => {
  const contact = { kind: "CONTACT", company: "Example Labs", companyUrl: "https://example.org" };
  const reason = { errors: ["Waterloo no longer checks general hiring contacts. Paste a job draft instead."], refused: true };
  for (const actor of [employer, admin]) assert.deepEqual(checkDraft(contact, actor), reason);
  const response = await validateRequest(request(contact), async () => employer, async () => false);
  assert.equal(response.status, 422);
  assert.deepEqual(await response.json(), reason);
  assert.doesNotMatch(draftPrompt + agentMarkdown(), /CONTACT|hiring contact/);
});
test("each site's approved draft address comes from its shipped settings, never from request headers", async () => {
  const names = ["NEXT_PUBLIC_IS_PREVIEW", "NEXT_PUBLIC_APP_URL", "DRAFT_JOB_PAGE"] as const;
  const saved = names.map(name => process.env[name]);
  const use = (vars: Record<string, string>) => names.forEach(name => {
    if (name in vars) process.env[name] = vars[name]; else delete process.env[name];
  });
  const shipped = (file: string) =>
    JSON.parse(readFileSync(file, "utf8").replace(/^\s*\/\/.*$/gm, "")).vars as Record<string, string>;
  const forged = () => draftGuide(new Request("https://evil.example/post-job", {
    headers: { host: "evil.example", "x-forwarded-host": "evil.example" },
  }));
  try {
    for (const [file, url, path] of [
      ["wrangler.jsonc", "https://waterloo.app/draft-job", "/draft-job"],
      ["wrangler.preview.jsonc", "https://preview.waterloo.app/post-job", "/post-job"],
    ]) {
      use(shipped(file));
      const guide = forged();
      const text = await guide.text();
      assert.equal(draftURL(), url);
      assert.ok(text.includes("Open " + url + "?format=html "));
      assert.doesNotMatch(text, /evil\.example/);
      assert.equal(guide.headers.get("link"), "<" + path + '?format=html>; rel="alternate"; type="text/html"');
      assert.ok(agentMarkdown().includes("(" + url + "?format=md&ref=waterloo.app)"));
    }
    // A build with neither setting has no draft page of its own.
    use({ NEXT_PUBLIC_APP_URL: "http://localhost:3000" });
    assert.equal(draftURL(), "https://preview.waterloo.app/post-job");
  } finally {
    names.forEach((name, i) => { if (saved[i] === undefined) delete process.env[name]; else process.env[name] = saved[i]; });
  }
});
test("email-only applications need role facts and cannot include contact information",async()=>{
  const {applyUrl,...fields}=draft;
  const byEmail={...fields,applyByEmail:true as const};
  assert.deepEqual(checkDraft(byEmail,employer),{draft:byEmail});
  for(const d of [fields,{...byEmail,applyUrl},{...byEmail,contactEmail:"test@example.org"},{...byEmail,requirement:"TBD"}]){
    assert.ok("errors" in checkDraft(d,employer));
  }
  const { validInbox, readLocal } = await import("./policy.ts");
  const local = readLocal({ ...byEmail, contactEmail: "test@example.org" });
  assert.deepEqual(local.fields, byEmail);
  assert.equal(validInbox(local.email, draft.companyUrl), true);
  for (const address of ["x@other.example", "x@example.org.evil.net","x@invalid","x@example.org?bcc=other","a@example.org\nx",""]) {
    assert.equal(validInbox(address,draft.companyUrl),false);
  }
  assert.ok(isDuplicate(byEmail,[{...draft,contactUrl:null}]));
  const response=await validateRequest(request(byEmail),async()=>employer,async()=>true);
  assert.equal(response.status,409);
});

const cash = { min: "80000", max: "95000", currency: "CAD", period: "YEAR" };

test("a draft keeps the stated pay and equity exactly, and drafts without pay stay valid", async () => {
  const stated = [
    { cash, equity: { offered: true, minPct: "0.1", maxPct: "0.25" } },
    { cash: { min: "32.5", max: "32.5", currency: "USD", period: "HOUR" } },
    { cash: { max: "9999999.99", currency: "CAD", period: "YEAR" }, equity: { offered: true } },
    { equity: { offered: true, minPct: "100" } },
    {},
  ];
  for (const pay of stated) {
    const sent = { ...draft, ...pay };
    const response = await validateRequest(request(sent), async () => employer, async () => false);
    const checked = (await response.json()).draft;
    assert.deepEqual(checked, sent);
    // The download is this object as JSON; reimporting it must give the same draft.
    assert.deepEqual(checkDraft(JSON.parse(JSON.stringify(checked)), employer), { draft: sent });
  }
});

test("unclear pay or equity is refused with the field to fix, before jobs are read", async () => {
  const bad = {
    cash: [null, {}, { currency: "CAD", period: "YEAR" }, { ...cash, min: "95000", max: "80000" },
      { ...cash, min: "0" }, { ...cash, min: "80,000" }, { ...cash, min: "$80k" }, { ...cash, min: 80000 },
      { ...cash, max: "95000.999" }, { ...cash, max: "10000000" }, { ...cash, currency: "EUR" },
      { ...cash, period: "MONTH" }, { min: "80000", currency: "CAD" }, { ...cash, bonus: "5000" }],
    equity: [null, { offered: false }, { minPct: "1" }, { offered: true, minPct: "0" },
      { offered: true, minPct: "101" }, { offered: true, minPct: "2", maxPct: "1" },
      { offered: true, maxPct: "0.00001" }, { offered: true, shares: "4000" }],
  };
  let reads = 0;
  for (const [field, values] of Object.entries(bad)) {
    for (const value of values) {
      const response = await validateRequest(request({ ...draft, [field]: value }),
        async () => employer, async () => { reads++; return false; });
      assert.equal(response.status, 422, JSON.stringify(value));
      const { errors } = await response.json();
      assert.equal(errors.length, 1, JSON.stringify(value));
      assert.match(errors[0], new RegExp("^For " + field + ","), JSON.stringify(value));
    }
  }
  assert.equal(reads, 0);
});

test("the pay examples an agent is given are ones the checker accepts", async () => {
  const guide = await draftGuide(new Request(origin + "/post-job")).text();
  const examples = guide.match(/\{.*?\}/g)!.map(example => JSON.parse(example));
  assert.equal(examples.length, 2);
  const [exampleCash, exampleEquity] = examples;
  assert.ok("draft" in checkDraft({ ...draft, cash: exampleCash, equity: exampleEquity }, employer));
});

test("a whole AI reply gives the draft and leaves the words around it behind", () => {
  const reply = "Here is your draft:\n\n```json\n" + JSON.stringify(draft, null, 2) + "\n```\n\nCheck the pay before posting.";
  assert.deepEqual(readReply(reply), draft);
  assert.deepEqual(readReply(reply + " I omitted {salary}."), draft);
  assert.deepEqual(readReply("Your draft: " + JSON.stringify(draft)), draft);
  assert.deepEqual(readReply(JSON.stringify([draft])), [draft]);
  assert.throws(() => readReply("Sorry, that posting is closed."));
});
