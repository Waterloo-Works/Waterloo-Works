// Publication regressions: preserve the poster's wording and quantities without sharing credentials or contacts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import { readDescriptions } from "./documents.ts";
import { readJobText } from "./jobText.ts";
import { cleanText, descriptionMarkdown, savedDescription, structuredDescription, unescapeText } from "./parse.ts";
import { renderIndex, renderJob } from "./render.ts";

const job = {
  id: "identity-intern", company: "Locksmith Labs", position: "Authorization OAuth2 Engineer",
  location: "Port Alder", employmentType: "INTERNSHIP", tags: [], createdAt: new Date("2026-02-10"),
  contactUrl: null, reviewedBy: "reviewer", notes: "We build login, password and account recovery tools. Join us.",
};

test("an authorization job keeps its Markdown page, index label and approved paragraph", async t => {
  const [doc] = await readDescriptions([job], {});
  const entry = renderJob(job, doc), index = renderIndex([job], null);
  assert.equal(doc.body, job.notes);
  assert.ok(entry.startsWith(`# ${job.position} — ${job.company}\n`));
  assert.ok(index.includes(`[${job.position} — ${job.company}]`));
  t.diagnostic(JSON.stringify({ entry, index }));
});

test("plain text keeps list items and literal angle brackets without turning them into HTML or email links", t => {
  const notes = "- Must have work authorization for Canada\n- GPA > 3.0 and < 4 years of experience\n" +
    "- Maintain List<Object>\n- Publish results\nSam <sam@example.org>";
  const html = renderToStaticMarkup(createElement(Markdown, null, descriptionMarkdown(notes)));
  assert.equal(html,
    "<ul>\n<li>Must have work authorization for Canada</li>\n<li>GPA &gt; 3.0 and &lt; 4 years of experience</li>\n" +
    "<li>Maintain List&lt;Object&gt;</li>\n<li>Publish results</li>\n</ul>\n<p>Sam</p>");
  assert.equal(readJobText(notes).description, notes.replace("\nSam <sam@example.org>", "\n\nSam"));
  t.diagnostic(html);
});

test("angle-bracket prose stays in its own paragraphs and bullets after approval or paste", async t => {
  const blocks = ["## About", "We build robots.", "Use <your favourite language> at work.",
    "Latency <a few ms, throughput >1M.", "- Write firmware\n- Document the <code> element"];
  const input = blocks.join("\n");
  const expected = "<h2>About</h2>\n<p>We build robots.</p>\n<p>Use &lt;your favourite language&gt; at work.</p>\n" +
    "<p>Latency &lt;a few ms, throughput &gt;1M.</p>\n<ul>\n<li>Write firmware</li>\n<li>Document the &lt;code&gt; element</li>\n</ul>";
  const pasted = readJobText(input).description;
  assert.equal(pasted, blocks.join("\n\n"));
  for (const value of [input, pasted]) {
    const [doc] = await readDescriptions([{ ...job, notes: value }], {});
    const html = renderToStaticMarkup(createElement(Markdown, null, doc.body));
    assert.equal(html, expected);
    t.diagnostic(html);
  }
});

test("punctuation and tag mentions do not join lines or hide later bullets", () => {
  for (const line of [
    "Use <your team's stack> or <language/framework of your choice>.",
    "Send <link to your portfolio> and <title of your best project>.",
    "Send <list of required skills>. Study <any type of engineering>.",
    "Build components like <Button /> and <Suspense/> here.",
    "- Latency <a few ms\n- No degree required\n- Serve >1M requests a day",
    "Use `<div>` or \"<section>\" instead of nested <div>s. Compare <div>/<span>.",
    "Build a <nav> with <form>, <select> and <input>. Draw on <canvas> and <svg>.",
    "- Keep p99 latency <a few ms\n- Serve >1M requests a day",
  ]) {
    const lines = ["We build robots.", line, "Apply by Friday."];
    const input = lines.join("\n"), expected = lines.join("\n\n");
    assert.equal(unescapeText(savedDescription(input)), expected);
    assert.equal(readJobText(input).description, expected);
  }
});

test("a long pasted comparison is prose, but HTML still has an attribute limit", () => {
  const words = Array.from({ length: 300 }, (_, i) => `word${i}`).join(" ");
  const notes = `- Latency <a few ms\n- ${words}\n- Serve >1M requests a day`;
  assert.equal(readJobText(notes).description, notes);
  assert.throws(() => readJobText(`<a href="/apply" ${words}>Apply</a>`), { reason: "unreadable" });
});

test("indented HTML list items keep their bullets without closing tags", () => {
  const input = "Duties:\n  <li> Write\n\t<li> Test";
  assert.equal(savedDescription(input), "Duties:\n\n- Write\n- Test");
  assert.equal(readJobText(input).description, "Duties:\n\n- Write\n- Test");
});

test("unclosed HTML still hides private text and keeps genuine paragraph breaks", () => {
  for (const tag of ["<span hidden>", "<x-note inert>", "<script>", "<style>", "<button disabled>",
    "<template>", "<noscript>", "<iframe>", "<textarea>", "<title>", "<script async>", "<div/hidden>", "<select multiple>"]) {
    assert.equal(savedDescription(`Write firmware. ${tag} Internal`), "Write firmware.", tag);
  }
  assert.equal(savedDescription("<p> Write firmware.\n<p> Test on robots."), "Write firmware.\n\nTest on robots.");
  assert.equal(savedDescription("Write firmware.<br>Test on robots."), "Write firmware.\n\nTest on robots.");
  assert.equal(savedDescription("Write firmware.<p/>Test on robots."), "Write firmware.\n\nTest on robots.");
});

test("a board's paragraphs retain dates, pay and the magnitude of mixed numbers and powers", t => {
  const expected = { url: "https://example.org/jobs/radar", company: "Lakeside Radar", title: "Signal Analyst" };
  const description = "<p>Work term: 2026-05-04 - 2026-08-28</p><p>Pay: 90000 - 120000 CAD</p>" +
    "<p>2½ years processing 10⁶ to 10¹² samples.</p><p hidden>Internal</p>";
  const posting = { "@type": "JobPosting", ...expected, hiringOrganization: { name: expected.company }, description };
  const page = `<script type="application/ld+json">${JSON.stringify(posting)}</script>`;
  const body = structuredDescription(page, expected);
  assert.equal(body, "Work term: 2026-05-04 - 2026-08-28\n\n" +
    "Pay: 90000 - 120000 CAD\n\n2 1⁄2 years processing 10^6 to 10^12 samples.");
  t.diagnostic(body);
});

test("pasting conflicting labels keeps both choices and the contact pass leaves ranges alone", t => {
  const kept = [`Title: ${job.position}`, "Title: Analyst", "Location: Remote", "Location: Waterloo, ON",
    "Work term: 2026-05-04-2026-08-28", "Pay: 90000-120000 CAD per year", "Requisition 716034810258"];
  const suggestion = readJobText(["Company: Lakeside Radar", "Employer: Lakeside Radar", ...kept].join("\n"));
  assert.deepEqual(suggestion, {
    company: "Lakeside Radar", description: kept.join("\n\n"),
    cash: { min: "90000", max: "120000", currency: "CAD", period: "YEAR" },
  });
  t.diagnostic(JSON.stringify(suggestion));
});

test("credentials and phones are removed in place, not the rest of a listing", () => {
  const examples = [
    "Authorization: Bearer example.42.demo", "Authorization: Basic ZGVtbzpkZW1v", "password=staging-only",
    'password: "example passphrase"', 'password is "demo passphrase"', "password is ‘example phrase’", "password is demo_74x2",
    "API key: demo_74x2", "access_token=example-42", "refresh token sample_3981",
    "**Password:** demo78451", "Bearer exampleToken", "Authorization: example_42", "Authorization: Token sample_3981",
    "sb_secret_example", "ww_submit_example", "ghp_demonstration123", "sk-example1234567890",
    "+1 (519) 555-0106", "519-555-0119 ext. 3", "519.555.0134", "5195550170", "519 - 555 - 0134", "519 555-0106", "+44 20 7946 0958",
  ];
  for (const example of examples) {
    const line = `Design sensors. ${example} Test firmware.`;
    assert.equal(descriptionMarkdown(line), "Design sensors. Test firmware.", example);
    assert.equal(readJobText(line).description, "Design sensors. Test firmware.", example);
  }
  const prose = "Work authorization: required. Build API key management, bearer authentication and access token rotation tools. " +
    "Implement authorization token validation for clients. A password is required.";
  assert.equal(descriptionMarkdown(prose), prose);
  assert.equal(readJobText(prose).description, prose);
});

test("a password on the following line stays out of a saved description", () => {
  const out = savedDescription("Build roads.\n\nPassword:\n\nlaneExample481\n\nShip it.");
  assert.equal(out.includes("laneExample481"), false);
  assert.match(out, /Build roads\.[\s\S]*Ship it\./);
  assert.match(savedDescription("Password:\n\nCheck the final route."), /Check the final route\./);
});

test("a passwd line stays out of a saved description", () => {
  const out = savedDescription("Build roads.\n\npasswd: shelfExample902\n\nShip it.");
  assert.equal(out.includes("shelfExample902"), false);
  assert.match(out, /Build roads\.[\s\S]*Ship it\./);
});

test("a password label with an encoded colon stays out of a saved description", () => {
  const out = savedDescription("Build roads.\n\nPassword&#58; harborExample617\n\nShip it.");
  assert.equal(out.includes("harborExample617"), false);
  assert.match(out, /Build roads\.[\s\S]*Ship it\./);
});

test("an obscured address leaves nothing behind in a saved description", () => {
  for (const address of [
    "ada(at)example.test", "ada (at) example (dot) test", "ada [at] example [dot] co [dot] test",
    "ada [at] example dot test", "josé(at)example.test", "<ada(at)example.test>",
  ]) assert.equal(savedDescription(`Write to ${address} about the role.`), "Write to about the role.", address);
});

test("job titles and skill sentences keep the words at and dot", () => {
  for (const title of ["Software Engineer at Cal.com", "Software Engineer at Green Dot Corporation"]) assert.equal(cleanText(title), title);
  for (const line of ["You are good at Next.js and Vue.js.", "You will look at the dot product of two vectors."]) assert.equal(savedDescription(line), line);
});

test("a sentence after a bare label keeps the label's list marker and blank line", () => {
  const html = "<p>Build roads.</p><ul><li>API key:</li><li>Rotate it every month.</li></ul>";
  assert.equal(savedDescription(html), "Build roads.\n\n- API key:\n- Rotate it every month.");
  assert.equal(savedDescription("Build roads.\n\nPassword:\n\nCheck the final route."), "Build roads.\n\nPassword:\n\nCheck the final route.");
});

test("work eligibility, grouped salaries and dotted dates survive publication and paste", t => {
  const lines = ["Work authorization: not required", "Pay: 90 000-120 000 CAD", "Term: 04.05.2026-28.08.2026"];
  const notes = lines.join("\n");
  const body = descriptionMarkdown(notes);
  assert.equal(body, lines.join("\n\n"));
  assert.equal(readJobText(notes).description, body);
  t.diagnostic(body);
});

test("hourly ranges keep decimal bounds alongside structured pay", t => {
  const notes = "Pay: CAD 120.00-145.00 per hour";
  const suggestion = readJobText(notes);
  assert.equal(descriptionMarkdown(notes), notes);
  assert.deepEqual(suggestion, {
    description: notes, cash: { min: "120", max: "145", currency: "CAD", period: "HOUR" },
  });
  t.diagnostic(JSON.stringify(suggestion));
});

test("phone labels and domestic dialing prefixes distinguish contacts from pay ranges", t => {
  for (const [label, phone] of [["Phone:", "07700 900123"], ["Phone:", "07700-900123"], ["Call us on", "07700 900123"]]) {
    const notes = `Location: London. ${label} ${phone} Remote work available.`;
    const body = descriptionMarkdown(notes);
    assert.equal(body, `Location: London. ${label} Remote work available.`);
    assert.deepEqual(readJobText(notes), { description: body });
    t.diagnostic(body);
  }
});

test("private destinations, hidden elements and comments stay out without losing visible words", t => {
  for (const notes of [
    'See <a href="/invite?token=demo">the guide</a> today.',
    "See [the guide](/invite?token=demo) today.",
    'See <time hidden data-url="/invite?token=demo">Staff only</time>the guide today.',
    'See <badge data-url="/invite?token=demo">the guide</badge> today.',
    'See <!-- /invite?token=demo -->the guide today.',
  ]) {
    const body = descriptionMarkdown(notes);
    assert.equal(body, "See the guide today.");
    assert.equal(readJobText(notes).description, body);
    t.diagnostic(body);
  }
});

test("comments do not collapse plain bullet lines", () => {
  const notes = "- Build sensors\n<!-- <b>Internal</b> -->\n- Check readings\n<!-- staff only -->";
  const expected = "- Build sensors\n- Check readings";
  assert.equal(descriptionMarkdown(notes), expected);
  assert.equal(readJobText(notes).description, expected);
});

test("explicit credentials in a role name never reach the public Markdown entry or index", t => {
  for (const secret of ["Bearer exampleToken", "password: moonlight", 'password is "demo passphrase"',
    "Authorization: Token sample_3981", "refresh token sample_3981", "password is demo_74x2"]) {
    const row = { ...job, position: `[Firmware](/invite?token=demo) ${secret} Engineer` };
    const entry = renderJob(row, { body: job.notes }), index = renderIndex([row], null);
    assert.ok(entry.startsWith(`# Firmware Engineer — ${job.company}\n`));
    assert.ok(index.includes(`[Firmware Engineer — ${job.company}]`));
    assert.doesNotMatch(entry + index, /invite\?token|exampleToken|moonlight|passphrase|sample_3981|demo_74x2/);
    for (const label of ["Title", "Company", "Location"]) {
      assert.deepEqual(readJobText(`${label}: Firmware ${secret} Engineer`), {
        description: `${label}: Firmware Engineer`,
      });
    }
    t.diagnostic(JSON.stringify({ entry, index }));
  }
});

test("direct Markdown fields publish link labels but not private attributes", t => {
  const link = (label: string) => `<a href="/invite?token=demo">${label}</a>`;
  const row = { ...job, position: `${link("Firmware")} Engineer`, company: link(job.company),
    location: link(job.location), tags: [link("Embedded")], salaryMin: link("CAD 90000"), salaryMax: link("CAD 120000") };
  const entry = renderJob(row, { body: job.notes }), index = renderIndex([row], null);
  for (const doc of [entry, index]) {
    for (const text of ["Firmware Engineer", job.company, job.location, "Embedded"]) assert.ok(doc.includes(text));
    assert.doesNotMatch(doc, /href|invite|token=demo/);
  }
  assert.match(entry, /CAD 90000[\s\S]*CAD 120000/);
  t.diagnostic(JSON.stringify({ entry, index }));
});
