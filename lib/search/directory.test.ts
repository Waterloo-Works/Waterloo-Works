import { strict as assert } from "node:assert";
import test from "node:test";
import { atLocation, changeSearch, clearedFilters, filterDirectory, filtersFrom, groupDirectory } from "./directory.ts";
import { filterByRole } from "./rolePresets.ts";

const job = { company: "Z", id: "one", position: "Engineer", tags: ["Data"], location: "Toronto · San Francisco", employmentType: "FULL_TIME" };
const jobs = [
  { ...job, id: "new", company: "A", position: "Account Executive", tags: [] },
  { ...job, id: "two", company: "A", position: "Software Engineer", core: { rank: 2, reason: "Packet routing · jitter" } },
  { ...job, id: "remote", company: "Elsewhere", location: "Remote", employmentType: "INTERNSHIP" },
  { ...job, id: "first", position: "Staff Infrastructure Engineer", core: { rank: 1, reason: "Compute fleets · throughput" } },
  job,
];
function visible(params: URLSearchParams) {
  const f = filtersFrom(params);
  return filterByRole(filterDirectory(jobs, f), f.focus).results.map(j => j.id);
}

// Reported bug: a bare search showed only a hidden San Francisco + Engineering preset.
test("a bare search lists every job, and only explicit filters or deep links narrow it", () => {
  for (const search of ["", "ref=waterloo.app", "shortlist=remote,first", "tab=saved", "selected=remote", "focus=all"]) {
    assert.equal(visible(new URLSearchParams(search)).length, jobs.length, search);
  }
  assert.deepEqual(visible(new URLSearchParams("loc=sf&focus=engineering")), ["two", "first", "one"]);
  assert.deepEqual(visible(new URLSearchParams("type=INTERNSHIP")), ["remote"]);
  assert.deepEqual(visible(new URLSearchParams("remote=true")), ["remote"]);
  assert.deepEqual(visible(new URLSearchParams("q=packet+jitter")), ["two"]);
  assert.equal(atLocation({ ...job, location: "Palo Alto, CA" }, "san francisco"), false);
  assert.equal(atLocation({ ...job, location: "SF · Remote" }, "san francisco"), true);
});

test("filter, select, clear, reload and close preserve intent and attribution", () => {
  const p = new URLSearchParams("ref=waterloo.app");
  changeSearch(p, { selected: "first" });
  assert.equal(p.toString(), "ref=waterloo.app&selected=first");
  changeSearch(p, { loc: "san francisco", focus: "engineering", selected: "" });
  assert.equal(visible(new URLSearchParams(p.toString())).length, 3);
  changeSearch(p, { loc: "" });
  assert.equal(visible(new URLSearchParams(p.toString())).length, 4);
  changeSearch(p, { selected: "remote" });
  changeSearch(p, { focus: "", selected: "" });
  assert.equal(p.toString(), "ref=waterloo.app");
  assert.equal(visible(new URLSearchParams(p.toString())).length, 5);
});

// Reported bug: Clear filters erased the search text too.
test("clearing filters keeps the search text in the URL, and the query clears on its own", () => {
  const p = new URLSearchParams("q=engineer&loc=toronto&focus=engineering&type=INTERNSHIP&tags=Data&ref=waterloo.app");
  assert.deepEqual(visible(p), []);
  changeSearch(p, clearedFilters);
  assert.equal(p.toString(), "q=engineer&ref=waterloo.app");
  assert.deepEqual(visible(new URLSearchParams(p.toString())), ["two", "remote", "first", "one"]);
  changeSearch(p, { q: "" });
  assert.equal(p.toString(), "ref=waterloo.app");
});

test("company order follows its best remaining role, without a posting volume boost", () => {
  const directory = (rows: typeof jobs, keep = false) => groupDirectory(rows, keep).map(g => g.map(j => j.id));
  assert.deepEqual(directory(jobs), [["first", "one"], ["two", "new"], ["remote"]]);
  assert.deepEqual(directory([...jobs].reverse()), directory(jobs));
  assert.equal(directory(jobs.filter(j => j.id !== "first"))[0][0], "two");
  assert.deepEqual(directory(jobs, true), [["new", "two"], ["remote"], ["first", "one"]]);
});
