import assert from "node:assert/strict";
import { test } from "node:test";
import { proposals, selectedChanges } from "./choices.ts";
import { parse } from "./parse.ts";

const titles = ["Developer", "Intern", "Data Analyst", "Team Lead", "Research Assistant"];
const employers = [
  "Kite Works", "Walnut Press", "Fern Labs", "Oak & Ash", "Northlake Transit", "Blue Harbour", "Pine Street Bakery", "Quill",
];
const dates = ["May 2024 – Present", "May 2023 – Aug 2023", "2021 – 2022", "Jan 2020 – Dec 2020", "09/2018 – 04/2019"];

// Five starting titles, eight starting employers and one to five jobs give 200 distinct histories.
function* histories() {
  for (const t of titles.keys()) {
    for (const e of employers.keys()) {
      const jobs = dates.map((date, i) => [
        titles[(t + i) % titles.length], employers[(e + i) % employers.length], date,
      ]);
      for (let count = 1; count <= jobs.length; count++) yield jobs.slice(0, count);
    }
  }
}

function check(rows: string[], jobs: string[][]) {
  const review = parse([["Experience", ...rows].join("\n")]);
  const actual = review.workHistory.map(({ position, company, startDate, endDate }) => [
    position, company, `${startDate} – ${endDate}`,
  ]);
  assert.deepEqual(actual, jobs, rows.join(" / "));
  assert.equal(review.fields.currentRole, jobs[0][0]);
  return review;
}

test("a subheading before title, dates and employer does not shift employers down one job", () => {
  for (const jobs of histories()) {
    const rows = jobs.flatMap(([title, employer, date]) => [title, date, employer]);
    check(["Selected roles", ...rows], jobs);
    check(["Selected Roles", ...rows], jobs);
  }
});

test("a note after employer, title and dates does not shift employers up one job", () => {
  for (const jobs of histories()) {
    const rows = jobs.flatMap(([title, employer, date]) => [employer, title, date]);
    check([...rows, "Volunteer work"], jobs);
  }
});

test("when either end could be a note, the employer assignments stay opt-in", () => {
  // If Cedar is the note, the employers are Elm and Willow. If Willow is the note,
  // they are Cedar and Elm. The reader shows the first complete pairs on a tie.
  const review = check(["Cedar", "Developer", "2024 – Present", "Elm", "Intern", "2022 – 2023", "Willow"], [
    ["Developer", "Cedar", "2024 – Present"], ["Intern", "Elm", "2022 – 2023"],
  ]);
  const blank = {
    currentRole: "", skills: [], location: "", school: "", degree: "", graduationYear: null,
    linkedinUrl: "", githubUrl: "", personalWebsite: "", experienceSummary: "",
  };
  const choices = proposals(review, blank);
  assert.equal(choices.find(({ key }) => key === "experienceSummary")?.checked, false);
  assert.deepEqual(selectedChanges(choices, [], blank), { currentRole: "Developer" });
});
