import { strict as assert } from "node:assert";
import test from "node:test";
import { filterByRole, selectedRoles } from "./rolePresets.ts";

const jobs = [
  { position: "Hardware Engineer", tags: [] },
  { position: "Research Engineer", tags: ["Labs"] },
  { position: "Autonomous Science Lead", tags: [] },
  { position: "Office Manager", tags: ["Operations"] },
  { position: "Networking Engineer", tags: ["Hardware Ops & Deployment"] },
  { position: "Engineering Recruiter", tags: ["People"] },
  { position: "Account Executive", tags: ["Sales"] },
];
test("no presets includes roles outside the three groups and ignores unknown URL values", () => {
  for (const csv of [null, "", "unknown"]) {
    assert.deepEqual(filterByRole(jobs, selectedRoles(csv)).results, jobs);
  }
});
test("multiple presets preserve ranking and include a cross-listed job only once", () => {
  const selected = selectedRoles("research,engineering,engineering");
  const { results, counts } = filterByRole(jobs, selected);
  assert.deepEqual(results, [jobs[0], jobs[1], jobs[2], jobs[4]]);
  assert.deepEqual(counts, { engineering: 3, ops: 2, research: 2 });
  selected.delete("engineering");
  assert.deepEqual(filterByRole(jobs, selected).results, [jobs[1], jobs[2]]);
  selected.add("ops");
  assert.deepEqual(filterByRole(jobs, selected).results, jobs.slice(1,5));
});
test("role counts reflect other filters and remain selectable at zero", () => {
  const { results, counts } = filterByRole(jobs.slice(0,2), selectedRoles("ops"));
  assert.deepEqual(results, []);
  assert.deepEqual(counts, { engineering: 2, ops: 0, research: 1 });
});
test("team tags and titles work without treating DevOps as business ops", () => {
  const batch = [
    { position: "Senior DevOps Engineer", tags: [] },
    { position: "Country Manager", tags: ["Operations"] },
    { position: "Product Manager, Research", tags: ["Engineering"] },
    { position: "Supply Chain Lead", tags: ["Hardware Engineering"] },
  ];
  assert.deepEqual(filterByRole(batch, selectedRoles("ops")).results, [batch[1],batch[3]]);
  assert.deepEqual(filterByRole(batch, selectedRoles("engineering")).results, [batch[0]]);
});

test("a growth analytics job needs explicit research evidence", () => {
  const growth = { position: "Growth Data Scientist", tags: ["Growth"] };
  const research = { position: "Research Scientist", tags: ["Labs"] };
  assert.deepEqual(filterByRole([growth, research], selectedRoles("research")).results, [research]);
});
