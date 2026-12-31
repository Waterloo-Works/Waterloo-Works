// Publication regressions: preserve the poster's wording and quantities without sharing credentials or contacts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import { readDescriptions } from "./documents.ts";
import { readJobText } from "./jobText.ts";
import { descriptionMarkdown, structuredDescription } from "./parse.ts";
import { renderIndex, renderJob } from "./render.ts";

test("an authorization job keeps its Markdown page, index label and approved paragraph", async () => {
  const job = {
    id: "identity-intern", company: "Locksmith Labs", position: "Authorization OAuth2 Engineer",
    location: "Waterloo", employmentType: "INTERNSHIP", tags: [], createdAt: new Date("2026-02-10"),
    contactUrl: null, reviewedBy: "reviewer", notes: "We build login, password and account recovery tools. Join us.",
  };
  const [doc] = await readDescriptions([job], {});
  assert.equal(doc.body, job.notes);
  assert.ok(renderJob(job, doc).startsWith(`# ${job.position} — ${job.company}\n`));
  assert.ok(renderIndex([job], null).includes(`[${job.position} — ${job.company}]`));
});

test("plain text keeps list items and literal angle brackets without turning them into HTML or email links", () => {
  const notes = "- Must have work authorization for Canada\n- GPA > 3.0 and < 4 years of experience\n" +
    "- Maintain List<Result>\nSam <sam@example.org>";
  const body = descriptionMarkdown(notes);
  assert.equal(renderToStaticMarkup(createElement(Markdown, null, body)),
    "<ul>\n<li>Must have work authorization for Canada</li>\n<li>GPA &gt; 3.0 and &lt; 4 years of experience</li>\n" +
    "<li>Maintain List&lt;Result&gt;</li>\n</ul>\n<p>Sam</p>");
  assert.equal(readJobText(notes).description, notes.replace("\nSam <sam@example.org>", "\n\nSam"));
});

test("a board's paragraphs retain dates, pay and the magnitude of mixed numbers and powers", () => {
  const expected = { url: "https://example.org/jobs/radar", company: "Lakeside Radar", title: "Signal Analyst" };
  const description = "<p>Work term: 2026-05-04 - 2026-08-28</p><p>Pay: 90000 - 120000 CAD</p>" +
    "<p>2½ years processing 10⁶ to 10¹² samples.</p><p hidden>Internal</p>";
  const posting = { "@type": "JobPosting", ...expected, hiringOrganization: { name: expected.company }, description };
  const page = `<script type="application/ld+json">${JSON.stringify(posting)}</script>`;
  assert.equal(structuredDescription(page, expected), "Work term: 2026-05-04 - 2026-08-28\n\n" +
    "Pay: 90000 - 120000 CAD\n\n2 1⁄2 years processing 10^6 to 10^12 samples.");
});

test("pasting conflicting labels keeps both choices and the contact pass leaves ranges alone", () => {
  const kept = ["Title: Analyst", "Title: Researcher", "Location: Remote", "Location: Waterloo, ON",
    "Work term: 2026-05-04-2026-08-28", "Pay: 90000-120000 CAD per year", "Requisition 716034810258"];
  const job = readJobText(["Company: Lakeside Radar", "Employer: Lakeside Radar", ...kept].join("\n"));
  assert.deepEqual(job, {
    company: "Lakeside Radar", description: kept.join("\n\n"),
    cash: { min: "90000", max: "120000", currency: "CAD", period: "YEAR" },
  });
});

test("credentials and phones are removed in place, not the rest of a listing", () => {
  const examples = [
    "Authorization: Bearer example.42.demo", "Authorization: Basic ZGVtbzpkZW1v", "password=staging-only",
    'password: "example passphrase"', "API key: demo_74x2", "access_token=example-42", "refresh token sample_3981",
    "**Password:** demo78451", "Bearer exampleToken", "Authorization: example_42",
    "sb_secret_example", "ww_submit_example", "ghp_demonstration123", "sk-example1234567890",
    "+1 (519) 555-0106", "519-555-0119 ext. 3", "519.555.0134", "5195550170", "519 - 555 - 0134", "+44 20 7946 0958",
  ];
  for (const example of examples) {
    const line = `Design sensors. ${example} Test firmware.`;
    assert.equal(descriptionMarkdown(line), "Design sensors. Test firmware.", example);
    assert.equal(readJobText(line).description, "Design sensors. Test firmware.", example);
  }
  const prose = "Work authorization: required. Build API key management, bearer authentication and access token rotation tools.";
  assert.equal(descriptionMarkdown(prose), prose);
});
