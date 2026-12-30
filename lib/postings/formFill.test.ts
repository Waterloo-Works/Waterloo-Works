// Intent (approved fill-form plan): a fill clears every untouched example or earlier suggestion it does
// not supply, protects manual edits including cleared fields and whole pay groups, never guesses a
// hiring contact, and revalidates pay through the shared model.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ashby, ashbyUrl, engineer, job, json, pageDown } from "./fixtures/web.ts";
import { formFill } from "./formFill.ts";

const found = async () => (await job(ashbyUrl(engineer), {
  "https://api.ashbyhq.com/posting-api/job-board/ramp?includeCompensation=true": json(ashby),
  [ashbyUrl(engineer)]: pageDown,
})).job;

test("an untouched form takes the stated facts and empties everything the source does not state", async () => {
  const { values, equity } = formFill(await found(), new Set());
  const { notes, location, ...rest } = values;
  assert.deepEqual(rest, {
    company: "", companyUrl: "", position: "Software Engineer, Security, Cloud", employmentType: "FULL_TIME",
    contact: "", contactUrl: ashbyUrl(engineer),
    currency: "USD", period: "YEAR", salaryMin: "211,400", salaryMax: "290,600", minPct: "", maxPct: "",
  });
  assert.ok(location && notes);
  assert.equal(equity, true);
});

test("a touched field, a touched pay group and touched equity are left as the person has them", async () => {
  const { values, equity } = formFill(await found(), new Set(["position", "contact", "salaryMax", "equity"]));
  for (const name of ["position", "contact", "currency", "period", "salaryMin", "salaryMax", "minPct", "maxPct"] as const) {
    assert.equal(name in values, false, name);
  }
  assert.equal(equity, null);
  assert.equal(values.contactUrl, ashbyUrl(engineer));
});

test("a typed equity bound keeps the whole equity section", () => {
  assert.equal(formFill({ equity: { offered: true, maxPct: "1" } }, new Set(["minPct"])).equity, null);
});

test("pay, equity and links the form would refuse are not suggested", () => {
  const { values, equity } = formFill({
    cash: { min: "200000", max: "100000", currency: "CAD", period: "YEAR" },
    equity: { offered: true, minPct: "101" }, companyUrl: "javascript:alert(1)",
  }, new Set());
  assert.deepEqual([values.salaryMin, values.salaryMax, values.companyUrl, equity], ["", "", "", false]);
});
