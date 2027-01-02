import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "../parse.ts";

function check(rows: string[], expected: string[][]) {
  const review = parse([["Experience", ...rows].join("\n")]);
  assert.deepEqual(review.workHistory.map(({ position, company, startDate, endDate }) =>
    [position, company, startDate, endDate]), expected, rows.join(" / "));
  assert.equal(review.fields.currentRole, expected.find((job) => job[3] === "Present")?.[0]);
  return review;
}

const developer = ["Developer", "Kite Works", "May 2024", "Present"];
const intern = ["Intern", "Walnut Press", "2022", "2023"];

test("a length or a place does not become the employer on an adjacent job", () => {
  for (const rows of [
    ["Kite Works", "Toronto, ON", "Developer", "May 2024 – Present", "Walnut Press", "Montreal, QC", "Intern", "2022 – 2023"],
    ["Developer", "May 2024 – Present (1 year) | Toronto, Ontario, Canada", "Kite Works",
      "Intern", "2022 – 2023 (1 year) | San Francisco Bay Area", "Walnut Press"],
    ["Kite Works", "Developer", "May 2024 – Present (1 year 3 months)", "Toronto, Ontario, Canada",
      "Walnut Press", "Intern", "2022 – 2023 (1 year)", "Montreal, Quebec, Canada"],
  ]) check(rows, [developer, intern]);
});

test("the first role cannot claim later employers across a place", () => {
  const review = check([
    "Developer", "2024 – Present", "Toronto, ON", "Kite Works", "Intern", "2022 – 2023", "Montreal, QC",
    "Walnut Press", "Designer", "2020 – 2021", "Waterloo, ON",
  ], [["Intern", "Kite Works", "2022", "2023"], ["Designer", "Walnut Press", "2020", "2021"]]);
  assert.deepEqual(review.workHistory.map((job) => job.evidence), [[4, 5, 6], [8, 9, 10]]);
});

test("a wrapped range with a length keeps both source lines and the marked highlights", () => {
  for (const mark of ["●", "▪"]) {
    const review = check([
      `${mark} Barista`, "Kite Works Inc., Toronto, ON", "May 2024 –", "Present (1 year 3 months)",
      `${mark} Built billing tools`, "Walnut Press", `${mark} Toronto, ON`, "Intern | 2022 – 2023",
    ], [["Barista", "Kite Works Inc.", "May 2024", "Present"], intern]);
    assert.deepEqual(review.evidence.currentRole, [1, 2, 3, 4]);
    assert.deepEqual(review.workHistory[0].highlights, [{ text: "Built billing tools", evidence: [5] }]);
    assert.deepEqual(review.workHistory[1].evidence, [6, 8]);
  }
});

test("a place with a promotion is not another employer", () => {
  check([
    "Kite Works", "Developer", "May 2024 – Present (1 year) | Greater Toronto Area",
    "Research Assistant", "2023 – 2024 (1 year) | Greater Toronto Area",
    "Walnut Press", "Intern", "2022 –", "2023 (1 year) | Toronto, Ontario, Canada",
  ], [developer, intern]);
});

test("a business acronym still names the employer beside an unfamiliar title", () => {
  for (const join of [" | ", "\n"]) {
    check([`Barista, IBM${join}2024 – Present`], [["Barista", "IBM", "2024", "Present"]]);
  }
});

test("a dated city bullet and a skills list cannot supply a neighbouring job", () => {
  check(["May 2024 – Present", "Developer", "Kite Works", "• Pune, India, 2018 – 2019"], [developer]);
  check(["Developer | May 2024 – Present", "Kite Works", "Python, SQL", "Intern | 2022 – 2023", "northlake transit"],
    [developer, ["Intern", "northlake transit", "2022", "2023"]]);
});

test("a province-qualified employer cannot push the next job onto the wrong date", () => {
  check([
    "Northlake Transit, California, United States", "May 2024 – Present", "Lab Technician",
    "Oak & Ash", "2022 – 2023", "Intern",
  ], [["Lab Technician", "Northlake Transit", "May 2024", "Present"], ["Intern", "Oak & Ash", "2022", "2023"]]);
});

test("employer-first jobs with unfamiliar titles keep the employer above each location", () => {
  check([
    "Northlake Transit", "Barista", "May 2024 – Present", "San Francisco, CA",
    "Pine Street Bakery", "Developer", "2022 – 2023", "Berlin, Germany",
    "Blue Harbour", "Barista", "2021 – 2022", "Berlin, Germany",
    "Oak & Ash", "Barista", "2020 – 2021", "Washington, D.C.",
  ], [
    ["Barista", "Northlake Transit", "May 2024", "Present"], ["Developer", "Pine Street Bakery", "2022", "2023"],
    ["Barista", "Blue Harbour", "2021", "2022"], ["Barista", "Oak & Ash", "2020", "2021"],
  ]);
});

test("a promotion or unreadable employer cannot take the job above a three-part place", () => {
  for (const joint of [" | ", "\n"]) {
    for (const employer of [[], ["Yahoo!"]]) {
      const rows = [
        "Kite Works", "Developer", `May 2024 – Present (1 year 3 months)${joint}Toronto, Ontario, Canada`,
        "Walnut Press", "Intern", `2022 – 2023 (1 year)${joint}Greater Toronto Area`,
        ...employer, "Research Assistant", `2021 – 2022 (1 year)${joint}Greater Toronto Area`,
        "Fern Labs", "Designer", `2019 – 2020 (1 year)${joint}Bengaluru, Karnataka, India`,
      ];
      check(rows, [developer, intern, ["Designer", "Fern Labs", "2019", "2020"]]);
    }
  }
});

test("employers that a state and country follow are not places below the jobs above them", () => {
  check([
    "Oak & Ash", "Developer", "May 2024 – Present", "Pine Street Bakery, California, United States", "Lab Technician", "2022 – 2023",
    "Blue Harbour, California, United States", "Product Manager", "2021 – 2022", "Quill", "Research Assistant", "2019 – 2020",
  ], [
    ["Developer", "Oak & Ash", "May 2024", "Present"], ["Lab Technician", "Pine Street Bakery", "2022", "2023"],
    ["Product Manager", "Blue Harbour", "2021", "2022"], ["Research Assistant", "Quill", "2019", "2020"],
  ]);
});

test("the employer above a place keeps the job when either line could be a city", () => {
  const first = ["Quill, Pune, India", "Toronto, Ontario", "Developer", "May 2024 – Present", "• Built a billing service"];
  const second = ["Blue Harbour, Canada", "Pune, India", "Barista", "2022 – 2023"];
  const names = [["Developer", "Quill", "May 2024", "Present"], ["Barista", "Blue Harbour", "2022", "2023"]];
  check(first, names.slice(0, 1));
  check([...first, ...second], names);
  // With nothing between the jobs, the place below the first one can belong to it.
  check([
    "Oak & Ash, India", "Developer | May 2024 – Present", "Toronto, Canada",
    "Quill, Canada", "Barista | 2022 – 2023", "Pune, India",
  ], [["Developer", "Oak & Ash", "May 2024", "Present"], ["Barista", "Quill", "2022", "2023"]]);
});
