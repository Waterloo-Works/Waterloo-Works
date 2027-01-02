// Intent, from leaks this closes: a page decodes character codes and posters wrap lines, so the filter reads a description as
// its reader does. Ordinary words beside an at sign or under a label stay. Every secret, address and number is made up.
import assert from "node:assert/strict";
import { test } from "node:test";
import { assertGrowsWithLength } from "./fixtures/cost.ts";
import { readJobText } from "./jobText.ts";
import { descriptionMarkdown, publicTitle, savedDescription, unescapeText } from "./parse.ts";

// The saved description and the pasted one, without the Markdown escapes.
const read = (text: string) => {
  const saved = unescapeText(savedDescription(text));
  assert.equal(readJobText(`Build tools.\n\n${text}`).description, `Build tools.\n\n${saved}`.trim(), text);
  return saved;
};
const reads = (lines: [string, string][]) => {
  for (const [text, shown] of lines) assert.equal(read(text), shown, text);
};

test("an address, phone number or secret written in character codes stays out", () => {
  for (const [line, shown] of [
    ["Write to ada&#64;example.test about it.", "Write to about it."], ["Write to ada&commat;example&#x2e;test about it.", "Write to about it."],
    ["Write to ada&lsqb;at&rsqb;example.test about it.", "Write to about it."], ["Write to ada&amp;amp;#0064;example.test about it.", "Write to about it."],
    ["Call 416&#45;555&#8209;0136 after class.", "Call after class."], ["Call &#52;16 555 0136 after class.", "Call after class."],
    ["Pass&amp;#8203;word&#00058; maple", ""], ["Pass&#119;ord&colon; maple", ""], ["API&nbsp;key&#x3D;maple", ""],
  ]) {
    assert.equal(read(line), shown, line);
    assert.equal(publicTitle(line), shown, line);
  }
  reads([
    ["Q&A, R&D and AT&T&#46;", "Q&A, R&D and AT&T."], ["Pay: &#36;30&ndash;&#36;40 &lt;hourly&gt;", "Pay: $30–$40 <hourly>"],
  ]);
});

test("a value after every kind of secret label and a sign-in token of any length stay out", () => {
  for (const label of ["Secret:", "API secret:", "Token:", "Passphrase:", "Pass phrase:", "client_secret=", "DB_PASSWORD=", "APP_SECRET:"]) {
    reads([[`${label} maple`, ""], [`${label}\nmaple`, ""]]);
    assert.doesNotMatch(publicTitle(`Engineer ${label} maple`), /maple/);
  }
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  for (const claims of [{}, { sub: "1" }, { sub: "1".repeat(300) }]) {
    const token = `${part({ alg: "none" })}.${part(claims)}.`;
    reads([[`Use ${token} to start.`, "Use to start."]]);
    assert.equal(publicTitle(`Engineer ${token}`), "Engineer");
  }
  const clearance = "Secret clearance: active or interim.";
  reads([[clearance, clearance], ["The secret to great tools: small teams.", "The secret to great tools: small teams."]]);
});

test("a phone number, address or passphrase split over two lines stays out", () => {
  reads([
    ["Call 416-555-\n0136 after class.", "Call\n\nafter class."], ["<p>(416) 555</p><p><b>0136</b></p>", ""], ["Phone: +44 20 7946\n0958", "Phone:"],
    ["Reach jane @\n@doe.test now", "Reach\n\nnow"], ["Write to ada\n[at] example [dot] test now", "Write to\n\nnow"], ["ada@example\n.test", ""],
    ["Passphrase: correct horse\nbattery staple", ""], ["Passphrase:\nCorrect Horse\nBattery Staple\nShip weekly.", "Ship weekly."],
    ['Password: "maple 1\nOak 2"', ""], ["Password\n: maple", ""],
  ]);
  for (const text of [
    "Term: 2026-05 - 2026-08\n\n90000-120000", "Pay 120 000\n\n4000 customers", "Salary: 60 000 -\n\n80 000 CAD", "Founded 2019\n\n100 000 customers",
    "Built with\n\n@angular/core", "You will rotate API keys\n\nPython and Go",
  ]) assert.equal(read(text), text);
});

test("the address of a reference-style link stays out", () => {
  for (const link of [
    "/invite?token=demo", "</invite?token=demo>", "invite?code=demo", '/invite "Guide"', "https://example.test/invite", "example.test/invite/demo",
  ]) {
    reads([[`See [the guide][x].\n\n[x]: ${link}`, "See [the guide][x]."]]);
    assert.doesNotMatch(read(`See [the guide][x].\n\n[x]:\n${link}`), /invite|demo/);
  }
  reads([["[Pay]: $30/hour", "[Pay]: $30/hour"], ["[Stack]: Node.js", "[Stack]: Node.js"]]);
});

test("a one-word heading or list item after a bare secret label stays, also when its public copy is read again", () => {
  for (const text of ["API key:\n\n- Python\n- Go", "API key:\n\n## Python\n\nShip weekly."]) assert.equal(read(text), text);
  reads([["API key:\n- maple", ""], ["<p>Password:</p><p><b>Maple</b></p>", ""], ["API key:\n- Maple2024x", ""]]);
  for (const text of ["API key:\n- Python\n- Go", "Password:\nmaple\nWelcome\nPython", "Welcome.\n\nToken:\n\nmaple\n\nRequired"]) {
    const copy = descriptionMarkdown(text);
    assert.equal(descriptionMarkdown(unescapeText(copy)), copy, text);
  }
});

test("a written-out at sign is an email address only with a dot after it", () => {
  for (const line of [
    "The operator (at) means matrix multiplication.", "Software Engineer (at) Acme", "Intern [at] Acme", "Meet (at) the front desk",
    "Type [@] to mention someone", "We use @Input. Ship weekly.", "Engineer @ Scale.ai",
  ]) {
    assert.equal(read(line), line);
    assert.equal(publicTitle(line), line);
  }
  reads([
    ["Reach jane (at) doe.test now", "Reach now"], ["Reach jane [at] doe [dot] test now", "Reach now"],
    ["Apply via jane (at) Doe Dot Test now", "Apply via now"], ["Reach jane @ Doe.test now", "Reach now"],
    ["Reach jane@doe. test now", "Reach now"],
  ]);
});

test("a short sentence or a code after a secret's name stays out", () => {
  for (const value of ["Maple syrup.", "It is maple."]) reads([[`Password:\n${value}\nShip it weekly.`, "Ship it weekly."]]);
  reads([["API key\nabc123def456", "API key"], ["Password -\nmaple", ""], ["API key\n\nBuild tools.", "API key\n\nBuild tools."]]);
});

test("codes, half lines, links and labels cost their length, not its square", () => {
  for (const piece of [
    "&amp;", "&#64;", "&#10;password:", "Call 416\n555 0136\n", "ada@\n", "[x]:\n", "[x]: /a ", "[x]:a", "[x]:a?", "API key:\n", "password: a. Bb cc ", "a_token_", "x (at) ",
  ]) {
    for (const run of [descriptionMarkdown, publicTitle]) assertGrowsWithLength(length => run(piece.repeat(length / piece.length)), 25_000, piece);
  }
});
