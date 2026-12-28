import assert from "node:assert/strict";
import { test } from "node:test";
import { authorize, checkDraft } from "../drafts/policy.ts";
import { jobSubmission } from "./attachments.ts";
import { examplePosting, preparePosting } from "./examplePosting.ts";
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
  notes: "Design the student tools used in weekly studio critiques.\n\nA portfolio with shipped interface work.",
};

test("the posting example uses the job draft fields and passes their rules", () => {
  assert.equal(JSON.stringify(examplePosting).includes("@"), false);
  assert.deepEqual(checkDraft(draft, employer), { draft });
});

test("a new posting still holding the example company, links or description is refused", () => {
  assert.deepEqual(preparePosting(examplePosting, "create"), { error: "Replace the example with your role." });
  for (const key of ["company", "companyUrl", "contactUrl", "notes"] as const) {
    assert.deepEqual(preparePosting({ ...replaced, [key]: examplePosting[key] }, "create"), {
      error: "Replace the example with your role.",
    });
  }
  assert.deepEqual(preparePosting({ ...replaced, location: examplePosting.location, salaryMin: examplePosting.salaryMin }, "create"), {
    fields: { ...replaced, location: examplePosting.location, salaryMin: examplePosting.salaryMin },
  });
});

test("replacing the example keeps the entered role, and an edit is not treated as the example", () => {
  assert.deepEqual(preparePosting(replaced, "create"), { fields: replaced });
  const cleared = {
    ...replaced, companyUrl: "", contactUrl: "", salaryMin: "", salaryMax: "", notes: "",
  };
  assert.deepEqual(preparePosting(cleared, "create"), { fields: cleared });
  assert.deepEqual(preparePosting(examplePosting, "edit"), { fields: examplePosting });
});

test("a new submission of the example is rejected before it is stored", async () => {
  const body = jobSubmission(examplePosting, []);
  const form = await new Request("http://localhost/api/jobs/submit", { method: "POST", body }).formData();
  assert.deepEqual(await readJobSubmission(form, null), { status: 400, error: "Replace the example with your role." });
});
