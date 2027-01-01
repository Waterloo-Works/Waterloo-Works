import assert from "node:assert/strict";
import { test } from "node:test";
import { authorize, checkDraft } from "../drafts/policy.ts";
import { jobSubmission } from "./attachments.ts";
import { examplePosting, exampleRefusal } from "./examplePosting.ts";
import { readJobSubmission } from "./jobSubmission.ts";

// Posting form requirement: an editable example that follows the job draft fields.
const employer = authorize(
  { email: "team@example.org", email_confirmed_at: "2026-05-01T00:00:00Z" },
  false,
  [{ name: "Example Labs", website: "https://www.example.org/", careersUrl: null }],
);
const [responsibility, requirement] = examplePosting.notes.split("\n\n");
const draft = {
  company: examplePosting.company,
  companyUrl: examplePosting.companyUrl,
  position: examplePosting.position,
  employmentType: examplePosting.employmentType,
  location: examplePosting.location,
  applyUrl: examplePosting.contactUrl,
  responsibility,
  requirement,
};
const replaced = {
  ...examplePosting,
  company: "Maple Studio",
  companyUrl: "https://studio.example",
  position: "Product Designer",
  location: "Toronto, ON",
  contact: "Design team",
  contactUrl: "https://studio.example/jobs/designer",
  salaryMin: "$90k",
  salaryMax: "$110k",
  cash: { min: "90000", max: "110000", currency: "CAD", period: "YEAR" },
  equity: null,
  notes: "Design the student tools used in weekly studio critiques.\n\nA portfolio with shipped interface work.",
};

test("the posting example uses the job draft fields and passes their rules", () => {
  assert.equal(JSON.stringify(examplePosting).includes("@"), false);
  assert.deepEqual(checkDraft(draft, employer), { draft });
});

test("a new posting still holding the example company, links, pay, contact or description is refused", () => {
  assert.deepEqual(exampleRefusal(examplePosting), {
    field: "company",
    message: "Replace the example company, website, hiring contact, application link, minimum salary, maximum salary and description.",
  });
  assert.deepEqual(exampleRefusal({ ...replaced, notes: examplePosting.notes }), {
    field: "notes",
    message: "Replace the example description.",
  });
  assert.deepEqual(exampleRefusal({ ...replaced, salaryMin: "$80k", salaryMax: "$96k" }), {
    field: "salaryMin",
    message: "Replace the example minimum salary and maximum salary.",
  });
  assert.deepEqual(exampleRefusal({ ...replaced, contact: "Hardware hiring team" }), {
    field: "contact",
    message: "Replace the example hiring contact.",
  });
  assert.equal(exampleRefusal({ ...replaced, location: examplePosting.location, position: examplePosting.position }), null);
  assert.equal(exampleRefusal({ ...replaced, salaryMin: "$80,000" }), null);
});

test("replacing or clearing the example is accepted, and an edit is not treated as the example", async () => {
  assert.equal(exampleRefusal(replaced), null);
  const cleared = {
    ...replaced, companyUrl: "", contactUrl: "", salaryMin: "", salaryMax: "", notes: "",
  };
  assert.equal(exampleRefusal(cleared), null);
  const saved = { id: "product-designer", revision: "2026-10-14T17:00:00.000Z", attachments: [] };
  const body = jobSubmission({ ...examplePosting, cash: "keep", equity: null }, [], saved);
  const form = await new Request("http://localhost/api/jobs/submit", { method: "POST", body }).formData();
  const edit = await readJobSubmission(form, { updatedAt: new Date(saved.revision), notes: examplePosting.notes, attachments: [] }, true);
  assert.equal("fields" in edit && edit.fields.company, examplePosting.company);
});

test("a new submission of the example is rejected before it is stored", async () => {
  const cash = { min: "80000", max: "96000", currency: "CAD", period: "YEAR" };
  const body = jobSubmission({ ...examplePosting, cash, equity: null }, []);
  const form = await new Request("http://localhost/api/jobs/submit", { method: "POST", body }).formData();
  assert.deepEqual(await readJobSubmission(form, null, true), {
    status: 400,
    error: "Replace the example company, website, hiring contact, application link, minimum salary, maximum salary and description.",
  });
});
