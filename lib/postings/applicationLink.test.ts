import assert from "node:assert/strict";
import { test } from "node:test";
import { jobSubmission } from "./attachments.ts";
import { checkJobForm } from "./jobForm.ts";
import { readJobSubmission } from "./jobSubmission.ts";

const posting = {
  company: "Harbour Instruments", companyUrl: "https://harbour.example", position: "Embedded Software Engineer",
  location: "Toronto, ON", employmentType: "FULL_TIME", contact: "Field team",
  notes: "Develop software for coastal weather stations.",
};

test("an application link needs a web host or a mail address, and may be blank", async () => {
  const refused = ["https:/harbour.example/jobs", "https:harbour.example", "https:///jobs", "https://",
    "mailto:", "mailto:?subject=Application", "mailto:Field team", "mailto:jobs@",
    "mailto:jobs@harbour.example,Field team", "javascript:alert(1)"];
  const kept = ["", "https://harbour.example/jobs", "http://harbour.example/jobs",
    "mailto:jobs+field@harbour.example?subject=Field%20team",
    "mailto:jobs@harbour.example,field@harbour.example"];
  for (const contactUrl of [...refused, ...kept]) {
    const values = { ...posting, contactUrl };
    const { errors } = checkJobForm(values, { create: false, equity: false });
    const result = await readJobSubmission(jobSubmission({ ...values, cash: null, equity: null, notes: posting.notes }, []), null, false);
    if (refused.includes(contactUrl)) {
      assert.equal(errors.contactUrl, "Enter a complete web address.", contactUrl);
      assert.equal("status" in result && result.status, 400, contactUrl);
    } else {
      assert.deepEqual(errors, {}, contactUrl);
      assert.equal("fields" in result, true, contactUrl);
      if ("fields" in result) assert.equal(result.fields.contactUrl, contactUrl || null);
    }
  }
});
