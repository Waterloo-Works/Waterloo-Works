// Intent, from a fault this fixes: approved job text is public, so a password, key, token or phone number in it stays
// out however it is worded, and an unclear line is dropped. Ordinary requirements, dates, pay and titles stay.
// Every secret and number here is made up.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readDescriptions } from "./documents.ts";
import { readJobText } from "./jobText.ts";
import { cleanText, descriptionMarkdown } from "./parse.ts";
import { renderJob } from "./render.ts";

const job = {
  id: "sandbox-intern", company: "Lakeside Radar", position: "Developer Intern", location: "Port Alder",
  employmentType: "INTERNSHIP", tags: [], createdAt: new Date("2026-02-10"), contactUrl: null, reviewedBy: "reviewer",
};
async function publicPage(line: string) {
  const row = { ...job, notes: `Build tools with us.\n${line}\nShip them weekly.` };
  const [doc] = await readDescriptions([row], {});
  return renderJob(row, doc);
}

// Each line, then every part of its value.
const credentials: [string, ...string[]][] = [
  ["The interview portal password is: Hunter22!", "Hunter22"], ["Password - Welcome2024", "Welcome2024"],
  ["Zoom password (Welcome2024)", "Welcome2024"], ["Password for the portal is Welcome2024", "Welcome2024"],
  ["Password to join: Zoom8841x", "Zoom8841x"], ["password is hunter", "hunter"], ["Password for the portal is moonlight", "moonlight"],
  ["Password: correct horse battery staple", "correct", "horse", "battery", "staple"], ["password: ab,cd!9xyz", "ab,", "cd!9xyz"],
  ["Password: Purple Monkey Dishwasher", "Purple", "Monkey", "Dishwasher"], ["Password: moonlight, tiger, river", "moonlight", "tiger", "river"],
  ['Password: "correct horse', "correct", "horse"], ["Password: Welcome2024 or Winter2025", "Welcome2024", "Winter2025"],
  ["API key for the sandbox: 8f3a9c77d21b44e0", "8f3a9c77d21b44e0"], ["API key - 8f3a9c77d21b44e0", "8f3a9c77d21b44e0"],
  ["API key: abc def ghi", "abc", "def", "ghi"], ["Access token (test): 9f8e7d6c5b4a", "9f8e7d6c5b4a"], ["Refresh token is: 7c6b5a49", "7c6b5a49"],
  ["Bearer token: abc123def456", "abc123def456"], ["Authorization: Digest moonlight", "moonlight"], ["Authorization code: 4471", "4471"],
  ["Password will be Welcome2024", "Welcome2024"], ["password was Welcome2024", "Welcome2024"], ["password → Welcome2024", "Welcome2024"],
  ["Use password moonlight to join", "moonlight"], ["Set the password to moonlight before the call", "moonlight"],
  ["moonlight is the password for the portal", "moonlight"], ["Use Welcome2024 as the password for the portal", "Welcome2024"],
  ["A password is required: moonlight", "moonlight"], ["A password is required. It is moonlight.", "moonlight"],
  ["You need a password for the portal. Use Welcome2024.", "Welcome2024"], ["Password reset: moonlight", "moonlight"],
  ["Password moonlight Engineer", "moonlight"], ["Password and pin moonlight", "moonlight"], ["**Password** - Welcome2024", "Welcome2024"],
];

test("a credential stays out of the public page and the pasted description however its line is worded", async () => {
  for (const [line, ...parts] of credentials) {
    const page = await publicPage(line), pasted = readJobText(`Build tools with us.\n${line}\nShip them weekly.`).description ?? "";
    for (const text of [page, pasted]) {
      assert.deepEqual(parts.filter(part => text.includes(part)), [], line);
      assert.match(text, /Build tools with us\.[\s\S]*Ship them weekly\./, line);
    }
    assert.deepEqual(parts.filter(part => cleanText(line).includes(part)), [], `field: ${line}`);
  }
});

const phones = [
  "98765 43210", "98765-43210", "43210-98765", "51955 50106", "030 12345678", "030-12345678", "0151 23456789", "(0151) 23456789",
  "0049 30 123456", "8613812345678", "5 1 9 5 5 5 0 1 0 6", "(0)20 7946 0958", "(020) 7946 0958", "(02) 9876 5432", "11 98765-4321",
  "519 (555) 0106", "519 555 (0106)", "519)555-0106", "+(1) 519 555 0106", "519. 555. 0106", "51-95-55-01-06", "937.319.2195.836",
  "(519) 555-0106", "519 555 0106 ext 4", "+44 20 7946 0958", "07700 900123",
];

test("a phone number is cut whole from its sentence in every grouping", async () => {
  for (const phone of phones) {
    for (const [before, after] of [["WhatsApp:", "after class."], ["Reach me at", "on weekdays."], ["T:", "(Sam)"]]) {
      const line = `${before} ${phone} ${after}`;
      assert.equal(descriptionMarkdown(line), `${before} ${after}`, line);
      assert.equal(readJobText(line).description, `${before} ${after}`, line);
    }
  }
  assert.ok((await publicPage("WhatsApp: 98765 43210")).includes("\n\nWhatsApp:\n\n"));
});

test("a phone number beside a date or pay range goes and the date and pay stay", () => {
  assert.equal(descriptionMarkdown("Pay: 90000-120000 CAD. WhatsApp 98765 43210 2026-05-04"), "Pay: 90000-120000 CAD. WhatsApp 2026-05-04");
});

const ordinary = [
  "Authorization OAuth2 Engineer", "Software Engineer, Authorization – Toronto", "Password Security Engineer", "API Key Platform Engineer",
  "We build login, password and account recovery tools. Join us.", "Own API key rotation, audit logs and rate limits.",
  "Experience with bearer token authentication, OAuth2 and OIDC.", "Password hashing with Argon2 and SHA-256", "Build username/password login",
  "The API key is stored in Vault", "A password is required.", "Never commit a password or an API key.", "A NoSQL and API key-value store",
  "Role-based authorization across services", "Work authorization is required. Pay: $32-$38/hour. Start: 2026-05-04.",
  "Must have work authorization for Canada", "Work authorization: Open work permit accepted", "Authorization: Canadian citizens only",
  "Work authorization and/or citizenship is required", "You must have authorization to work in the US without H-1B sponsorship",
  "Term: 2026-05-04 - 2026-08-28", "Dates: 2026.05.04-2026.08.28", "01-05-2026 31-08-2026", "Term: 2026-05 - 2026-08",
  "2025-2026 2026-2027 academic years", "Academic year 2024 - 2025 (12 months)", "Pay: 90 000-120 000 CAD", "Pay: 52375-61250 CAD per year",
  "90000-120000", "Pay: CAD 120.00-145.00 per hour", "Pay up to 120000 (2026)", "Founded in 2025. 100 000 customers since.",
  "Requisition 716034810258", "Job ID: JR-2026-0012345", "Process 100000000000 events a day",
];

const titles = [
  "Software Engineer, Authorization – Toronto", "Identity and Authorization – Toronto", "Head of Authorization – Remote",
  "Password Security Engineer", "API Key Platform Engineer", "Authorization OAuth2 Engineer", "Password Manager Product Lead",
];

test("a job whose title names a credential keeps its title and its public page", async () => {
  for (const position of titles) {
    const row = { ...job, position, notes: "Build tools with us." };
    const [doc] = await readDescriptions([row], {});
    assert.match(renderJob(row, doc) ?? "", new RegExp(`^# ${position} — Lakeside Radar\n`), position);
  }
});

test("ordinary requirements, titles, dates, pay and posting numbers stay word for word", async () => {
  for (const line of ordinary) {
    assert.equal(descriptionMarkdown(line), line);
    assert.equal(readJobText(`Build tools with us.\n${line}`).description, `Build tools with us.\n\n${line}`);
    assert.ok((await publicPage(line)).includes(`\n\n${line}\n\n`), line);
  }
});
