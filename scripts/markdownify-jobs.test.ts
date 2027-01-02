import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./markdownify-jobs.ts", import.meta.url));
const old = '{"old":"snapshot"}';
type Answer = { status: number; headers?: Record<string, string>; body?: string };

const pageUrl = (id: string) => `https://www.ycombinator.com/companies/example/jobs/${id}`;
const boardKey = "12345678-1234-1234-1234-123456789abc";
const boardUrl = `https://jobs.ashbyhq.com/example/${boardKey}`;
const boardApi = "https://api.ashbyhq.com/posting-api/job-board/example";
const readable = (id: string): Answer => ({ status: 200, headers: { "content-type": "text/html" }, body:
  `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", url: pageUrl(id), title: "Intern",
    hiringOrganization: { name: "Example" }, description: "<p>Design PCBs</p>" })}</script>` });

// Runs the real script in its own folder. Only the answers to its requests are made up.
function refresh(jobs: Record<string, string>, answers: Record<string, Answer>) {
  const dir = mkdtempSync(join(tmpdir(), "markdownify-jobs-"));
  try {
    const folder = join(dir, "lib/postings");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "snapshot.generated.json"), old);
    const results = Object.entries(jobs).map(([id, applyUrl]) => ({ id, company: "Example", position: "Intern", applyUrl }));
    const all = { ...answers, "https://waterloo.app/api/jobs?limit=50&offset=0": {
      status: 200, body: JSON.stringify({ results, nextOffset: null }),
    } };
    const stub = `const answers = ${JSON.stringify(all)};
      globalThis.fetch = async url => {
        const answer = answers[url];
        if (!answer) throw Error("No answer for " + url);
        return new Response(answer.body ?? null, answer);
      };`;
    const { status, stdout, stderr } = spawnSync(process.execPath,
      ["--import", `data:text/javascript,${encodeURIComponent(stub)}`, script],
      // A test run in a color terminal would otherwise put color codes in the output.
      { cwd: dir, env: { ...process.env, FORCE_COLOR: "0" }, encoding: "utf8" });
    assert.deepEqual(readdirSync(folder), ["snapshot.generated.json"], stderr);
    return { status, stdout, stderr, snapshot: readFileSync(join(folder, "snapshot.generated.json"), "utf8") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const jobs = { open: pageUrl("open"), gone: pageUrl("gone") };

for (const status of [404, 410]) {
  test(`a job page that answers ${status} leaves the snapshot without stopping the refresh`, () => {
    const result = refresh(jobs, { [jobs.open]: readable("open"), [jobs.gone]: { status } });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(Object.keys(JSON.parse(result.snapshot)), ["open"]);
  });
}

test("a job that was not read stops the refresh, even beside a removed one", () => {
  const html = { "content-type": "text/html" };
  const unread: Record<string, [url: string, answers: Record<string, Answer>]> = {
    outage: [pageUrl("other"), { [pageUrl("other")]: { status: 503 } }],
    challenge: [pageUrl("other"), { [pageUrl("other")]: { status: 404, headers: { "cf-mitigated": "challenge" } } }],
    "no answer": [pageUrl("other"), {}],
    "changed page": [pageUrl("other"), { [pageUrl("other")]: { status: 200, headers: html, body: "<h1>Intern</h1>" } }],
    "missing board": [boardUrl, { [boardApi]: { status: 404 } }],
    "empty board": [boardUrl, { [boardApi]: {
      status: 200, headers: { "content-type": "application/json" }, body: '{"jobs":[]}',
    } }],
  };
  for (const [name, [url, answers]] of Object.entries(unread)) {
    const result = refresh({ ...jobs, other: url }, { ...answers, [jobs.open]: readable("open"), [jobs.gone]: { status: 404 } });
    assert.equal(result.status, 1, name);
    assert.match(result.stderr, /Incomplete refresh/, name);
    assert.match(result.stdout, /missing: \[ 'other' \]/, name);
    assert.equal(result.snapshot, old, name);
  }
});
