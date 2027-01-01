import assert from "node:assert/strict";
import { test } from "node:test";
import { Prisma } from "@prisma/client";
import { jobSubmission } from "./attachments.ts";
import { checkJobForm, keepsPay } from "./jobForm.ts";
import { readJobSubmission } from "./jobSubmission.ts";
import { payReview, payText, publicPay, readAmount, readPercent } from "./pay.ts";

// Requested of the posting form: validation for minimum and maximum pay, and equity for startups.
const job = {
  company: "Maple Studio", companyUrl: "https://studio.example", position: "Product Designer",
  contact: "Design team", contactUrl: "https://studio.example/jobs/designer", location: "Toronto, ON",
  employmentType: "FULL_TIME", notes: "Design the student tools used in weekly studio critiques.",
};
const cash = { min: "110000", max: "145000", currency: "CAD", period: "YEAR" };
const saved = { id: "product-designer", revision: "2026-10-14T17:00:00.000Z", attachments: [] };
const previous = { updatedAt: new Date(saved.revision), notes: job.notes, attachments: [] };
const columns = (fields: object, names: string[]) =>
  Object.fromEntries(names.map(name => [name, (fields as Record<string, unknown>)[name]]));

async function submit(pay: object, edit = false) {
  const body = jobSubmission({ ...job, ...pay }, [], edit ? saved : undefined);
  const form = await new Request("http://localhost/api/jobs/submit", { method: "POST", body }).formData();
  return readJobSubmission(form, edit ? previous : null, true);
}

test("typed pay accepts grouping, a dollar sign and k, and refuses anything unclear", () => {
  assert.deepEqual(["$80k", "80,000", "$ 32.50", "1.25K", "9999999.99"].map(readAmount),
    ["80000", "80000", "32.5", "1250", "9999999.99"]);
  for (const text of ["0", "-5", "1,00", "80 000", "12.345", "10000000", "DOE", "80k-90k", "1e5", ".", "1.234k", "12.340"]) {
    assert.equal(readAmount(text), null, text);
  }
  assert.deepEqual([".5%", "0.1", "100"].map(readPercent), ["0.5", "0.1", "100"]);
  for (const text of ["0", "100.1", "0.00001", "0.10000%", "-1", "1,5"]) assert.equal(readPercent(text), null, text);
});

test("a reversed range is reported on the maximum, and a single bound is kept as one", () => {
  const reversed = checkJobForm({ ...job, salaryMin: "145k", salaryMax: "110k", minPct: "2", maxPct: "1" },
    { create: true, equity: true });
  assert.deepEqual(reversed.errors, { salaryMax: "Use at least 145,000.", maxPct: "Use at least 2%." });
  const from = checkJobForm({ ...job, salaryMin: "$30.50", salaryMax: "", period: "HOUR", currency: "USD" },
    { create: true, equity: false });
  assert.equal(payText(from), "From USD 30.50/hour");
});

test("pay and equity read the same from a range, a fixed amount, a single bound or an offer alone", () => {
  const range = { cash: { ...cash, currency: "CAD" as const, period: "YEAR" as const } };
  assert.equal(payText({ ...range, equity: { offered: true, minPct: "0.1", maxPct: "0.3" } }),
    "CAD 110,000–145,000/year + 0.1–0.3% equity");
  assert.equal(payText({ cash: { max: "45", currency: "CAD", period: "HOUR" }, equity: { offered: true } }),
    "Up to CAD 45/hour + equity offered");
  assert.equal(payText({ equity: { offered: true, minPct: "1", maxPct: "1" } }), "1% equity");
  assert.equal(payText({ salaryMin: "$80k", salaryMax: "$96k" }), "$80k – $96k");
  assert.equal(payText({}), null);
});

test("the server refuses pay the browser would refuse", async () => {
  const bad = [
    { cash: { ...cash, min: "145000", max: "110000" }, equity: null },
    { cash: { ...cash, min: "0" }, equity: null },
    { cash: { ...cash, min: "$110k" }, equity: null },
    { cash: { ...cash, max: "145000.999" }, equity: null },
    { cash: { currency: "CAD", period: "YEAR" }, equity: null },
    { cash: { ...cash, currency: "EUR" }, equity: null },
    { cash, equity: { offered: true, minPct: "101" } },
    { cash, equity: { offered: true, minPct: "2", maxPct: "1" } },
    { cash: "keep", equity: null },
    { salaryMin: "110000", salaryMax: "145000" },
  ];
  for (const pay of bad) {
    assert.deepEqual(await submit(pay), { status: 400, error: "Check the job details, pay and links." },
      JSON.stringify(pay));
  }
});

test("a new job stores exact decimals and readable text for older readers", async () => {
  const result = await submit({ salaryMin: "110k", salaryMax: "145k", cash, equity: { offered: true } });
  assert.ok("fields" in result);
  assert.deepEqual(columns(result.fields, ["cashMin", "cashMax", "cashCurrency", "cashPeriod", "salaryMin", "salaryMax",
    "equityOffered", "equityMinPct"]), {
    cashMin: "110000", cashMax: "145000", cashCurrency: "CAD", cashPeriod: "YEAR",
    salaryMin: "CAD 110,000/year", salaryMax: "CAD 145,000/year", equityOffered: true, equityMinPct: null,
  });
});

test("an edit leaves saved pay text alone until pay is replaced or cleared", async () => {
  const unrelated = await submit({ cash: "keep", equity: null }, true);
  assert.ok("fields" in unrelated);
  for (const column of ["salaryMin", "salaryMax", "cashMin", "cashCurrency"]) {
    assert.equal(column in unrelated.fields, false, column);
  }
  const cleared = await submit({ cash: null, equity: null }, true);
  assert.ok("fields" in cleared);
  assert.deepEqual(columns(cleared.fields, ["salaryMin", "salaryMax", "cashMin"]),
    { salaryMin: null, salaryMax: null, cashMin: null });

  // A job with only old text starts with empty amounts.
  const blank = { salaryMin: "", salaryMax: "", currency: "CAD", period: "YEAR" };
  assert.equal(keepsPay({ ...blank, currency: "USD" }, blank, false), true);
  assert.equal(keepsPay(blank, blank, true), false);
  assert.equal(keepsPay({ ...blank, salaryMin: "90k" }, blank, false), false);
});

test("a reviewer is told about missing or one-sided pay", () => {
  assert.equal(payReview({ equity: { offered: true } }), "No base pay listed. Check local pay disclosure rules.");
  assert.equal(payReview({ salaryMin: "$80k" }), "Only one end of the pay range. Check local pay disclosure rules.");
  assert.equal(payReview({ cash: { min: "80000", currency: "CAD", period: "YEAR" } }),
    "Only one end of the pay range. Check local pay disclosure rules.");
  assert.equal(payReview({ salaryMin: "$80k", salaryMax: "$96k" }), null);
});

test("stored decimals reach pages as plain strings", () => {
  const row = publicPay({
    cashMin: new Prisma.Decimal("110000.00"), cashMax: null, cashCurrency: "CAD", cashPeriod: "YEAR",
    equityOffered: true, equityMinPct: new Prisma.Decimal("0.1000"), equityMaxPct: new Prisma.Decimal("0.3000"),
  });
  assert.deepEqual(row, {
    cash: { min: "110000", max: undefined, currency: "CAD", period: "YEAR" },
    equity: { offered: true, minPct: "0.1", maxPct: "0.3" },
  });
});
