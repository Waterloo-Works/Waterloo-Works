// Intent, from a fault this fixes: approved job text is public, so a password, key, token or phone number in it stays
// out however it is worded, and an unclear line is dropped. Ordinary requirements, dates, pay and titles stay.
// Every secret and number here is made up.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readDescriptions } from "./documents.ts";
import { assertGrowsWithLength } from "./fixtures/cost.ts";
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
  ["The password is stored as maple", "maple"], ["The access token is stored as maple", "maple"], ["Password is stored in vault maple", "maple"],
  ["Password is encrypted maple tree", "maple", "tree"], ["Password is hashed maple", "maple"], ["Password security word maple", "maple"],
  ["Password rotation maple", "maple"], ["Password managers maple", "maple"], ["API key management maple", "maple"],
  ["Password authentication guest / maple", "guest", "maple"], ["Welcome2024 opens the portal, password required", "Welcome2024"],
  ["Password is support", "support"], ["Password Rotation – Maple", "Maple"], ["Password maple Engineer", "maple"],
  ["Your authorization is maple", "maple"], ["Use authorization maple to join", "maple"], ["Token: maple", "maple"], ["**Token:** maple", "maple"],
  ["PIN: 4471", "4471"], ["Passcode is stored as maple", "maple"], ["Client secret for the portal: maple", "maple"], ["API token - maple", "maple"],
  ["Session token maple", "maple"], ["Secret key: maple", "maple"], ["Access key: maple", "maple"],
  // The value comes before the name.
  ["Sign in with maple (our shared password for the team account)", "maple"], ["maple - password for the team account", "maple"],
  ["Try maple, our password for the API", "maple"], ["Reach the portal with tiger, the access token for the team", "tiger"],
  ["Use maple. Password for login.", "maple"], ["Token maple, API key for the platform", "maple"],
  ["Login guest, then maple. Password for staff only.", "maple"], ["Portal: maple-tiger. Password is required.", "maple", "tiger"],
  ["Guest account: maple / tiger (username / password for login)", "maple", "tiger"], ["Code word maple; password for the client login", "maple"],
  ["Enter maple when asked for a password", "maple"], ["Maple - Password for the Team Account", "Maple"], ["Tiger (Password)", "Tiger"],
  ["support - password for the team account", "support"],
  ["Password secure", "secure"], ["Secure. Password for login.", "Secure"], ["Our secure maple password", "maple"],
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

test("a word this filter does not know hides the line wherever it follows the name", () => {
  for (const line of ["Build password reset and account recovery tools", "Rotate the API key every 90 days", "The access token is stored in Vault"]) {
    const words = line.split(" "), name = words.findIndex(word => /^(?:password|key|token)$/.test(word));
    for (let gap = name + 1; gap <= words.length; gap++) {
      const changed = [...words.slice(0, gap), "maple", ...words.slice(gap)].join(" ");
      assert.equal(descriptionMarkdown(changed), "", changed);
    }
  }
});

// Each piece is repeated after its first words. Job notes may hold 100,000 characters and anyone can post them.
const hostile: [string, string, string?][] = [
  ["", "api key and "], ["", "authorization and "], ["", "password is required. "], ["", "authorization: a "], ["", "[a]("],
  ["password is x ", "[a]("], ["password is x ", "a@"], ["password ", "(", "1"], ["password rotation a", "-", "a"], ["call ", "1 ("],
  ["", "passwords ", "password"],
];

test("text that repeats a name, a mark or one long word costs its length, not its square", () => {
  for (const [start, piece, end = ""] of hostile) {
    assertGrowsWithLength(length => descriptionMarkdown(start + piece.repeat(length / piece.length) + end), 25_000, start + piece);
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

const jobWords = ["Questions about the job:", "To discuss this position:", "Ask about the role:", "About this posting", "Job", "Ref", "Job ID: T-"];

test("a phone number after a word for the job goes, as no posting number is written like one", () => {
  for (const before of jobWords) {
    for (const phone of ["020-7946-0958", "98765-43210", "030-12345678", "0151-23456789"]) {
      assert.equal(descriptionMarkdown(`${before} ${phone} after class.`), `${before} after class.`, `${before} ${phone}`);
    }
  }
  assert.equal(descriptionMarkdown("Questions about the job: 8613812345678"), "Questions about the job:");
});

const besideNumbers = [
  ["The term ends in August 2026.", "519 555 0106", "is the best number."], ["Salary: 60000.", "226 555 0199", "for questions."],
  ["Since 2020", "(519 555 0106)", "by phone."], ["Start in 2026.", "416 555 0123 ext 4", "by text."], ["Budget 500000.", "416 555 0123", "after class."],
  ["Pay 60000", "(519) 555-0106", "after class."], ["Founded 2019.", "987 654 3210", "(Sam)"],
];

test("a phone number after a year or pay goes and the year and pay stay", () => {
  for (const [before, phone, after] of besideNumbers) {
    const line = `${before} ${phone} ${after}`;
    assert.equal(descriptionMarkdown(line), `${before} ${after}`, line);
    assert.equal(readJobText(line).description, `${before} ${after}`, line);
  }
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
  "Authorization not required", "Authorization not needed", "Password and pin are required", "Password and username are required",
  "API key and secret are required", "Keep your password safe.", "Reset your password if you have trouble logging in.",
  "Rotate the API key every 90 days.", "Access token for the API", "API key in Vault", "Experience building secure password reset flows", "Support password resets for 3,000 staff",
  "Design tokens and themes", "Pin headers and connectors",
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
  "Password Security Engineer, Toronto", "Product Manager, Password Reset – Toronto", "Authorization – Platform Engineer",
  "Software Developer Intern - Authorization (Winter 2027)", "Software Engineer Intern, Authorization - Summer 2026",
  "Software Engineer, Authorization – New Grad 2026", "Authorization Engineer II", "Authorization Engineer 2", "Sr. Authorization Engineer (L5)",
  "Software Engineer - Authorization & Identity", "Software Engineer, Authorization & Identity (Fall 2026)", "UX Writer, Password Manager",
  "Growth Marketer, API Key Platform", "Cryptography Fellow, Password Security", "Summer Student, Password Security",
  "Help Desk Agent (Password Resets)", "Tester, Password Reset", "QA Tester, API Key Management",
  "Summer Student, Authorization (Winter 2027)", "Password Manager QA Engineer", "Senior Software Engineer, Password Manager Backend",
];

// Each title, then the word in it that could be a value.
const secretTitles = [
  ["Software Engineer, Authorization – Maple 2", "Maple"], ["Software Engineer - Authorization (Maple 2027)", "Maple"],
  ["Software Engineer - Authorization & Maple", "Maple"], ["Authorization Engineer Maple II", "Maple"], ["Authorization Engineer 4471", "4471"],
  ["Authorization Engineer Summer2026", "Summer2026"], ["Authorization – Summer 2026", "2026"], ["Intern - Password (Winter 2027)", "2027"],
  ["Password Engineer 2", "2"], ["Maple Student, Password", "Maple"], ["Maple Student - Password for the Team", "Maple"],
  ["Maple Student Password Reset", "Maple"], ["Student Password – Maple", "Maple"], ["Summer Student, Password Maple", "Maple"],
  ["Summer Student, Password Reset – Maple", "Maple"], ["Tester, Maple, Password Reset", "Maple"],
  ["Maple – Student, Password Reset", "Maple"], ["Summer Student, Authorization (Maple 2027)", "Maple"],
  ["Password Backend", "Backend"], ["Password Manager QA", "QA"], ["Password Manager QA Maple Engineer", "Maple"],
];

test("a job whose title names a credential keeps its title and its public page", async () => {
  for (const position of titles) {
    const row = { ...job, position, notes: "Build tools with us." };
    const [doc] = await readDescriptions([row], {});
    assert.equal(renderJob(row, doc).split("\n")[0], `# ${position} — Lakeside Radar`);
  }
});

test("a job title that could hold a secret is never shown", async () => {
  for (const [position, part] of secretTitles) {
    const row = { ...job, position, notes: "Build tools with us." };
    const [doc] = await readDescriptions([row], {});
    assert.equal(cleanText(position).includes(part), false, position);
    assert.equal(renderJob(row, doc), "", position);
  }
});

test("ordinary requirements, titles, dates, pay and posting numbers stay word for word", async () => {
  for (const line of ordinary) {
    assert.equal(descriptionMarkdown(line), line);
    assert.equal(readJobText(`Build tools with us.\n${line}`).description, `Build tools with us.\n\n${line}`);
    assert.ok((await publicPage(line)).includes(`\n\n${line}\n\n`), line);
  }
});
