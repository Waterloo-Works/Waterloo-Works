import assert from "node:assert/strict";
import { test } from "node:test";
import { proposals, selectedChanges } from "./choices.ts";
import { parse } from "./parse.ts";

function check(rows: string[], expected: string[][]) {
  const review = parse([["Experience", ...rows].join("\n")]);
  const history = review.workHistory.map(({ position, company, startDate, endDate }) => [position, company, startDate, endDate]);
  assert.deepEqual(history, expected, rows.join(" / "));
  const current = expected.find((job) => /^(?:present|current|now)$/i.test(job[3]));
  assert.equal(review.fields.currentRole, current?.[0]);
  return review;
}

const tester = ["Tester", "Fern Labs", "2020", "2021"];
const barista = ["Barista", "Rose Labs", "2022", "Present"];

test("a dated job does not need a word from a list of titles", () => {
  for (const header of ["Tester at Fern Labs", "Tester @ Fern Labs", "Tester | Fern Labs", "Tester, Fern Labs"]) {
    check([`${header} | 2020 – 2021`], [tester]);
    check([header, "2020 – 2021"], [tester]);
    check(["2020 – 2021", header], [tester]);
  }
  check(["Tester at Fern Labs | Waterloo | 2020 – 2021"], [tester]);
  check(["Fern Labs | Tester | 2020 – 2021"], [tester]);
  check(["Pastry Chef at Lead Kitchen | May 2021 to Current"], [["Pastry Chef", "Lead Kitchen", "May 2021", "Current"]]);
  check(["Certified public accountant at Cedar | 2021 – 2023"], [["Certified public accountant", "Cedar", "2021", "2023"]]);
  check(["stagehand at green room | 2017 - now"], [["stagehand", "green room", "2017", "now"]]);
});

test("the current role comes from the header, not a familiar title in a bullet", () => {
  const review = check(["Barista at Rose Labs | 2022 – Present", "● Worked for Senior Designer at Rose Labs"], [barista]);
  assert.deepEqual(review.evidence.currentRole, [1]);
  assert.deepEqual(review.workHistory[0].evidence, [1]);
  assert.deepEqual(review.workHistory[0].highlights, [{ text: "Worked for Senior Designer at Rose Labs", evidence: [2] }]);
});

test("unfamiliar titles can occupy every header, including adjacent jobs on separate lines", () => {
  const jobs = [barista, ["Line Cook", "Elm Kitchen", "2021", "2022"], tester];
  for (const layout of [
    (t: string, e: string, d: string) => [t, e, d],
    (t: string, e: string, d: string) => [d, t, e],
    (t: string, e: string, d: string) => [t, d, e],
    (t: string, e: string, d: string) => [`${t} | ${d}`, e],
    (t: string, e: string, d: string) => [t, `${e} | ${d}`],
  ]) {
    check(jobs.flatMap(([title, employer, start, end]) => layout(title, employer, `${start} – ${end}`)), jobs);
  }
});

test("employer-first jobs can show their order without a listed title", () => {
  check(["Oak & Ash", "Barista", "May 2024 – Present", "Blue Harbour", "Tester", "2021 – 2023"], [
    ["Barista", "Oak & Ash", "May 2024", "Present"], ["Tester", "Blue Harbour", "2021", "2023"],
  ]);
  check(["Cedar", "Developer", "2023 – Present", "Willow", "Pilot", "2021 – 2023"], [
    ["Developer", "Cedar", "2023", "Present"], ["Pilot", "Willow", "2021", "2023"],
  ]);
});

test("a capitalized continuation cannot displace the header above a marked date", () => {
  const review = check([
    "Team Lead at Fern Labs", "• Full time May 2024 – Present",
    "• Worked with the 2019 – 2020", "Lead Designer at Bay Studio",
    "Barista at Northlake Transit", "• Full time May 2023 – Aug 2023",
    "• Worked with the 2019 – 2020", "Lead Designer at Bay Studio",
    "Cashier at Blue Harbour", "• Full time 2021 – 2022",
    "• Coordinated the 2019 – 2020 rollout with the", "Lead Designer at Bay Studio",
    "Cashier at Walnut Press", "• Full time Jan 2020 - Dec 2020",
    "• Worked with the 2019 – 2020", "lead designer at Bay Studio",
  ], [
    ["Team Lead", "Fern Labs", "May 2024", "Present"],
    ["Barista", "Northlake Transit", "May 2023", "Aug 2023"],
    ["Cashier", "Blue Harbour", "2021", "2022"],
    ["Cashier", "Walnut Press", "Jan 2020", "Dec 2020"],
  ]);
  assert.deepEqual(review.workHistory.map((job) => job.evidence), [[1, 2], [5, 6], [9, 10], [13, 14]]);
});

test("mixed layouts use the job's dates even beside a wrapped title or a dated sentence", () => {
  const intern = ["Intern", "Walnut Press", "2016", "2017"];
  for (const description of [
    ["• Worked with the 2019 – 2020", "Lead Designer at Bay Studio"],
    ["• Led the rollout, 2018 – 2019, with the team"],
    ["Moved records to the new store, 2018 – 2019"],
    ["● Ran the 2018 – 2019 migration"],
  ]) {
    check([
      "Barista at Rose Labs | 2022 – Present", ...description,
      "Tester", "Fern Labs", "2020 – 2021", ...description,
      "• Full-time, 2016 – 2017", "Intern at Walnut Press", ...description,
    ], [barista, tester, intern]);
    check([
      "2022 – Present", "Barista at Rose Labs", ...description,
      "Tester at Fern Labs", "2020 – 2021", ...description,
      "Intern | 2016 – 2017", "Walnut Press",
    ], [barista, tester, intern]);
  }
});

test("a date in prose is not employment, even next to an undated title", () => {
  for (const line of [
    "• Ran the 2019 – 2020 migration", "Worked at Rose Labs during 2019 – 2020",
    "● Worked for Senior Designer at Rose Labs | 2019 – 2020", "Moved records to the new store, 2018 – 2019",
    "• Served 50 customers at Rose Labs, 2019 – 2020", "Collaborated with Lead Designer at Rose Labs | 2019 – 2020",
    "• Dean's List, 2018 – 2019", "Awards: First prize | 2018 – 2019",
  ]) {
    check(["Cook at Oak Street", line], []);
    check([line, "Tester at Fern Labs | 2020 – 2021"], [tester]);
  }
});

const pastDeveloper = ["Developer", "Kite Works", "2019", "2020"];
const currentDeveloper = ["Developer", "Kite Works", "2022", "Present"];

test("a marked header after a complete job is not a location", () => {
  for (const mark of ["●", "▪", "•", "-"]) {
    const rows = ["Developer at Kite Works | 2019 – 2020", `${mark} Barista at Rose Labs`, "2022 – Present"];
    const review = check(rows, [pastDeveloper, barista]);
    assert.deepEqual(review.evidence.currentRole, [2, 3]);
    check(["Rose Labs", `${mark} Barista`, "2022 – Present"], [barista]);
    check(["2022 – Present", `${mark} Barista`, "Rose Labs"], [barista]);
  }
});

test("a marked or plain work location can separate a paired header and its dates", () => {
  for (const location of ["Remote", "Hybrid", "On-site", "• Toronto", "Toronto, ON", "▪ Remote"]) {
    for (const rows of [["Developer at Kite Works", location, "2022 – Present"], ["2022 – Present", location, "Developer at Kite Works"]]) {
      const review = check(rows, [currentDeveloper]);
      assert.deepEqual(review.evidence.currentRole, [1, 3]);
    }
  }
  check(["Developer at Kite Works", "• Trained staff at Rose Labs", "2022 – Present"], []);
});

test("team and staff can qualify a title after a word ending in ed", () => {
  for (const title of ["Embedded Team Lead", "Embedded Staff Engineer", "Embedded team lead"]) {
    const expected = [[title, "Fern Labs", "2024", "Present"]];
    check([`${title} at Fern Labs | 2024 – Present`], expected);
    check([title, "Fern Labs", "2024 – Present"], expected);
    check(["2024 – Present", `● ${title} @ Fern Labs`], expected);
  }
});

test("training and other action clauses stay in highlights even when they name an employer", () => {
  for (const action of [
    "Trained staff", "Mentored students", "Supervised volunteers", "Hired staff", "Served customers",
    "Trained new staff", "Coached the team", "Mentored new students", "Supervised part-time staff",
    "Trained staff on scheduling", "Trained Team", "Onboarded new staff",
  ]) {
    const line = `• ${action} at Rose Labs`;
    check([`${line}, 2019 – 2020`], []);
    for (const bullet of [line, `${line}, 2019 – 2020`]) {
      const review = check([
        "Developer at Kite Works", "2019 – 2020", bullet, "2022 – Present", "Intern at Walnut Press",
      ], [pastDeveloper, ["Intern", "Walnut Press", "2022", "Present"]]);
      assert.deepEqual(review.workHistory[0].highlights, [{ text: bullet.slice(2), evidence: [3] }]);
    }
  }
  check(["● Registered nurse at Rose Labs", "2022 – Present"], [["Registered nurse", "Rose Labs", "2022", "Present"]]);
});

test("an undated action cannot claim the next current role", () => {
  const review = parse([[
    "Experience", "Developer at Kite Works", "2019 – 2020", "• Trained staff at Rose Labs", "2022 – Present", "Intern at Walnut Press",
  ].join("\n")]);
  const blank = {
    currentRole: "", skills: [], location: "", school: "", degree: "", graduationYear: null,
    linkedinUrl: "", githubUrl: "", personalWebsite: "", experienceSummary: "",
  };
  assert.deepEqual(selectedChanges(proposals(review, blank), [], blank), { currentRole: "Intern" });
});

test("explicit joins cannot change the order of names in other jobs", () => {
  const rows = ["Oak & Ash", "Barista", "May 2024 – Present", "Blue Harbour", "Tester", "2021 – 2023"];
  const expected = [["Barista", "Oak & Ash", "May 2024", "Present"], ["Tester", "Blue Harbour", "2021", "2023"]];
  for (const join of ["at", "@"]) {
    const header = `Developer ${join} Kite Works`;
    for (const other of [[`${header} | 2019 – 2020`], [header, "2019 – 2020"], ["2019 – 2020", header]]) {
      check([...rows, ...other], [...expected, pastDeveloper]);
      check([...other, ...rows], [pastDeveloper, ...expected]);
    }
  }
});

test("separated work types and hours are not names on either side of a date", () => {
  for (const label of ["Full-time", "Part time", "Contract", "20 hours per week", "20 hrs/week", "Full-time | Remote"]) {
    for (const dates of [`2022 – Present | ${label}`, `${label} | 2022 – Present`]) {
      check(["Developer at Kite Works", dates], [currentDeveloper]);
      check([`• ${dates}`, "Barista at Rose Labs"], [barista]);
    }
  }
});

test("a leading work type or hours cannot replace either explicitly joined name", () => {
  for (const join of ["at", "@"]) {
    const header = `Barista ${join} Rose Labs`;
    for (const label of ["Full-time", "20 hrs/week", "Contract | 20 hours"]) {
      check([`2022 – Present | ${label} | ${header}`], [barista]);
      check([`${label} · ${header} · 2022 – Present`], [barista]);
      check([`${label} | ${header}`, "2022 – Present"], [barista]);
    }
    check([`2022 – Present | Full-time | Trained new staff ${join} Rose Labs`], []);
  }
});

test("an invalid employer cannot win the date of a complete job", () => {
  for (const line of ["• Maintained CI/CD pipelines", "CI/CD pipelines", "A".repeat(76), "staff@example.org"]) {
    check(["Analyst at Pine Labs | 2018 – 2020", line, "2022 – Present", "Developer", "Kite Works"], [
      ["Analyst", "Pine Labs", "2018", "2020"], currentDeveloper,
    ]);
    check([`Developer at ${line} | 2022 – Present`], []);
  }
});
