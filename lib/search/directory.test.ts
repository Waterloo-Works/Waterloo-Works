import { strict as assert } from "node:assert";
import test from "node:test";
import { jobsHref } from "./lastSearch.ts";
import { atLocation, changeSearch, clearedFilters, didYouMean, filterDirectory, filtersFrom, groupDirectory, locationOptions, markMatches, optionCounts, removals, resultsFor } from "./directory.ts";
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

test("a bare search opens on Engineering, and every other link or focus=all lists all jobs", () => {
  for (const search of ["", "ref=waterloo.app", "loc="]) {
    assert.deepEqual(visible(new URLSearchParams(search)), ["two", "remote", "first", "one"], search);
    assert.deepEqual([...filtersFrom(new URLSearchParams(search)).focus], ["engineering"], search);
  }
  for (const search of ["shortlist=remote,first", "tab=saved", "selected=remote", "focus=all"]) {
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
  assert.equal(p.toString(), "ref=waterloo.app&focus=engineering&selected=first");
  changeSearch(p, { loc: "san francisco", focus: "engineering", selected: "" });
  assert.equal(visible(new URLSearchParams(p.toString())).length, 3);
  changeSearch(p, { loc: "" });
  assert.equal(visible(new URLSearchParams(p.toString())).length, 4);
  changeSearch(p, { selected: "remote" });
  changeSearch(p, { focus: "", selected: "" });
  assert.equal(p.toString(), "ref=waterloo.app&focus=all");
  assert.equal(visible(new URLSearchParams(p.toString())).length, 5);
  // Closing a job later must not bring the Engineering default back.
  changeSearch(p, { selected: "first" });
  changeSearch(p, { selected: "" });
  assert.equal(visible(new URLSearchParams(p.toString())).length, 5);
});

// Reported bug: Clear filters erased the search text too.
test("clearing filters keeps the search text in the URL, and the query clears on its own", () => {
  const p = new URLSearchParams("q=engineer&loc=toronto&focus=engineering&type=INTERNSHIP&tags=Data&ref=waterloo.app");
  assert.deepEqual(visible(p), []);
  changeSearch(p, clearedFilters);
  assert.equal(p.toString(), "q=engineer&focus=all&ref=waterloo.app");
  assert.deepEqual(visible(new URLSearchParams(p.toString())), ["two", "remote", "first", "one"]);
  changeSearch(p, { q: "" });
  assert.equal(p.toString(), "focus=all&ref=waterloo.app");
});

// Requested: group the Tags filter into clusters; older links that name an original tag still work.
test("tags filter by cluster, and an old link's original tag counts as its cluster", () => {
  const roles = [
    { ...job, id: "counsel", company: "Mecka AI", position: "Data Privacy Counsel", tags: ["Operations", "Finance & Legal", "Hybrid"] },
    { ...job, id: "tax", company: "Whop", position: "US Indirect Tax Lead", tags: ["Finance", "On-site"] },
    { ...job, id: "recruiter", company: "Mecka AI", position: "Technical Recruiter", tags: ["People", "Talent Acquisition", "Hybrid"] },
    { ...job, id: "teleop", company: "Mecka AI", position: "Robotics Engineer, Teleoperation", tags: ["Hardware Ops & Deployment", "Robotics Deployment", "Hybrid"] },
  ];
  const shown = (search: string) => filterDirectory(roles, filtersFrom(new URLSearchParams(search))).map(j => j.id);
  assert.deepEqual(shown("tags=finance"), ["counsel", "tax"]);
  assert.deepEqual(shown("tags=finance,hardware"), ["counsel", "tax", "teleop"]);
  assert.deepEqual(shown("tags=People+Ops"), ["counsel", "recruiter"]);
  assert.deepEqual(shown("tags=Hybrid"), ["counsel", "tax", "recruiter", "teleop"]);
  const p = new URLSearchParams("tags=People+Ops&ref=waterloo.app&focus=all");
  changeSearch(p, { loc: "toronto" });
  assert.equal(p.toString(), "tags=operations&ref=waterloo.app&focus=all&loc=toronto");
  const hidden = new URLSearchParams("tags=Hybrid&ref=waterloo.app&focus=all");
  changeSearch(hidden, { loc: "toronto" });
  assert.equal(hidden.toString(), "ref=waterloo.app&focus=all&loc=toronto");
});

test("company order follows its best remaining role, without a posting volume boost", () => {
  const directory = (rows: typeof jobs, keep = false) => groupDirectory(rows, keep).map(g => g.map(j => j.id));
  assert.deepEqual(directory(jobs), [["first", "one"], ["two", "new"], ["remote"]]);
  assert.deepEqual(directory([...jobs].reverse()), directory(jobs));
  assert.equal(directory(jobs.filter(j => j.id !== "first"))[0][0], "two");
  assert.deepEqual(directory(jobs, true), [["new", "two"], ["remote"], ["first", "one"]]);
});

const real = [
  { id: "a", company: "Waymo", position: "Software Engineer, Perception", tags: [], location: "New York, NY", employmentType: "FULL_TIME", mentions: ["python", "c++"] },
  { id: "b", company: "Emailer", position: "Account Manager", tags: [], location: "Toronto, ON", employmentType: "INTERNSHIP", mentions: [] },
  { id: "c", company: "Cohere", position: "Machine Learning Intern", tags: ["AI"], location: "Toronto, ON", employmentType: "INTERNSHIP", mentions: ["pytorch"] },
];
const ids = (q: string, extra = "") => resultsFor(real, filtersFrom(new URLSearchParams("q=" + encodeURIComponent(q) + "&focus=all" + extra))).map(j => j.id);

test("search finds skills a posting mentions, short forms, and word starts but not word middles", () => {
  assert.deepEqual(ids("python"), ["a"]);
  assert.deepEqual(ids("c++"), ["a"]);
  assert.deepEqual(ids("nyc"), ["a"]);
  assert.deepEqual(ids("ml"), ["c"]);
  assert.deepEqual(ids("swe"), ["a"]);
  assert.deepEqual(ids("intern"), ["c"]);
  assert.deepEqual(ids("ai"), ["c"]);
});

test("a misspelled word offers the listing word it likely meant, and a nonsense word offers none", () => {
  assert.equal(didYouMean(real, "enginer"), "engineer");
  assert.equal(didYouMean(real, "pythn toronto"), "python toronto");
  assert.equal(didYouMean(real, "python"), null);
  assert.equal(didYouMean(real, "zzzzzz"), null);
});

test("option counts ignore their own filter, and an empty result names what each removal would give", () => {
  const f = filtersFrom(new URLSearchParams("loc=new+york&type=INTERNSHIP&focus=all"));
  assert.equal(resultsFor(real, f).length, 0);
  assert.deepEqual(removals(real, f), [{ facet: "loc", count: 2 }, { facet: "type", count: 1 }]);
  // Dropping the type filter would still find nothing in Waterloo, so only the location is offered.
  assert.deepEqual(removals(real, filtersFrom(new URLSearchParams("loc=waterloo&type=INTERNSHIP&focus=all"))), [{ facet: "loc", count: 2 }]);
  const counts = optionCounts(real, f);
  assert.equal(counts.loc.toronto, 2);
  assert.equal(counts.loc["new york"], 0);
  assert.equal(counts.loc.waterloo, 0);
  assert.equal(counts.type.FULL_TIME, 1);
  assert.equal(counts.type.PART_TIME, undefined);
});

test("locations outside the fixed cities become options, most common first", () => {
  const rows = [...real,
    { ...real[0], id: "d", location: "Austin, TX" }, { ...real[0], id: "e", location: "Austin, TX (Hybrid)" },
    { ...real[0], id: "f", location: "London, UK" }];
  assert.deepEqual(locationOptions(rows).slice(-2), [{ value: "austin", label: "Austin" }, { value: "london", label: "London" }]);
  assert.equal(locationOptions([{ location: "London; Berlin", tags: [] }]).some(o => o.label.includes(";")), false);
  assert.equal(locationOptions(rows).length, 8);
  assert.equal(optionCounts(rows, filtersFrom(new URLSearchParams("focus=all"))).loc.austin, 2);
});

test("Jobs link restores only a stored Jobs search, without its open job", () => {
  assert.equal(jobsHref("/job-search?q=python&loc=toronto&selected=abc"), "/job-search?q=python&loc=toronto");
  assert.equal(jobsHref("/job-search?selected=abc"), "/job-search");
  assert.equal(jobsHref(null), "/job-search");
  assert.equal(jobsHref("https://evil.example/job-search"), "/job-search");
  assert.equal(jobsHref("//evil.example"), "/job-search");
  assert.equal(jobsHref("/job-search/../admin"), "/job-search");
  assert.equal(jobsHref("/job-search?q=go&onboarding=forced&selected=a"), "/job-search?q=go");
});

test("matching words are marked, including a short form's spelled-out words", () => {
  assert.deepEqual(markMatches("Machine Learning Intern, Email", "intern"),
    [{ text: "Machine Learning ", hit: false }, { text: "Intern", hit: true }, { text: ", Email", hit: false }]);
  assert.deepEqual(markMatches("New York, NY", "nyc").map(p => p.text + p.hit), ["New York" + true, ", NY" + false]);
  assert.deepEqual(markMatches("Plain", ""), [{ text: "Plain", hit: false }]);
});

test("a selected city stays in the location options when a Remote listing also names it", () => {
  const jobs = [{ location: "Oakland, CA · Remote", tags: [] }];
  assert.ok(locationOptions(jobs, ["oakland"]).some(o => o.value === "oakland" && o.label === "Oakland"));
  assert.equal(locationOptions(jobs).some(o => o.value === "oakland"), false);
});

// Rows are real Whop listings, with the categories the board shows as tags.
test("the Engineering default keeps engineering titles and drops people, finance and recruiting roles", () => {
  const row = (position: string, tag: string) => ({ ...job, position, tags: [tag, "On-site"] });
  const whop = [
    row("Analytics Engineer, Strategic Finance", "Finance"), row("Member of Technical Staff — iOS", "Engineering"),
    row("Product Security Engineer", "Engineering"),
    row("Director of People Operations and Systems", "People"),
    row("Senior Accountant, Accounts Payable & Accounting Operations", "Finance"),
    row("Engineering Recruiter (Contract)", "People"), row("Payroll Specialist", "Finance"),
  ];
  const f = filtersFrom(new URLSearchParams());
  assert.deepEqual(filterByRole(whop, f.focus).results.map(j => j.position), whop.slice(0, 3).map(j => j.position));
  assert.equal(filterByRole(whop, filtersFrom(new URLSearchParams("focus=all")).focus).results.length, whop.length);
});

test("typed words that name Object.prototype members are plain words", () => {
  for (const word of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
    assert.deepEqual(ids(word), [], word);
    assert.equal(didYouMean(real, word), null, word);
    assert.equal(markMatches("Plain", word)[0].hit, false, word);
  }
});

test("bay area and pm expand to what listings spell out, and notes are searched", () => {
  const rows = [
    { ...real[0], id: "pa", location: "Palo Alto, CA", position: "Product Manager" },
    { ...real[1], id: "sf", location: "San Francisco, CA", notes: "Our stack is Rust and Go" },
    { ...real[2], id: "bay", location: "Hybrid, Bay Area" },
  ];
  const find = (q: string) => resultsFor(rows, filtersFrom(new URLSearchParams("focus=all&q=" + encodeURIComponent(q)))).map(j => j.id);
  assert.deepEqual(find("bay area"), ["pa", "sf", "bay"]);
  assert.deepEqual(find("pm"), ["pa"]);
  assert.deepEqual(find("rust"), ["sf"]);
});
