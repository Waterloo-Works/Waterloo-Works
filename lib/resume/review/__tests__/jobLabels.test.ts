import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "../parse.ts";

function check(rows: string[], expected: string[][]) {
  const review = parse([["Experience", ...rows].join("\n")]);
  assert.deepEqual(review.workHistory.map(({ position, company, startDate, endDate }) =>
    [position, company, startDate, endDate]), expected, rows.join(" / "));
}

const shopify = "Shopify, Toronto, Canada", oak = "Oak Grill, Toronto, Canada";
const jobs = [["Developer", "Shopify", "May 2024", "Present"], ["Cashier", "Oak Grill", "May 2023", "April 2024"]];

test("a work type or a heading alone on a line does not replace an employer before a country", () => {
  check(["Developer", shopify, "May 2024 – Present", "Contract"], [jobs[0]]);
  for (const label of ["Full-time", "Part time", "Contract", "Permanent", "Temporary", "Seasonal", "Casual", "Summer term",
    "(Full-time)", "Full-time · Remote", "Responsibilities", "Key responsibilities", "Main duties", "Tasks",
    "Key projects", "Achievements", "Accomplishments", "Highlights", "Overview", "Job description"]) {
    check(["Developer", shopify, "May 2024 – Present", label, "Cashier", oak, "May 2023 – April 2024", label], jobs);
    check(["Developer | May 2024 – Present", shopify, label, "Cashier | May 2023 – April 2024", oak, label], jobs);
    check(["Developer", "May 2024 – Present", shopify, label, "Cashier", "May 2023 – April 2024", oak, label], jobs);
  }
});

test("Volunteer and Internship can be titles but never employers", () => {
  for (const title of ["Volunteer", "Internship", "Apprenticeship", "Co-op"]) {
    check([title, "Food Bank", "May 2024 – Present"], [[title, "Food Bank", "May 2024", "Present"]]);
    check(["Food Bank", title, "May 2024 – Present"], [[title, "Food Bank", "May 2024", "Present"]]);
    check([title, shopify, "May 2024 – Present", "Cashier", oak, "May 2023 – April 2024"], [[title, ...jobs[0].slice(1)], jobs[1]]);
    for (const line of [title, `(${title})`, `${title} · Remote`]) {
      check(["Developer", shopify, "May 2024 – Present", line], [jobs[0]]);
      check(["Developer | May 2024 – Present", shopify, line, "Designer | May 2023 – April 2024", oak, line],
        [jobs[0], ["Designer", ...jobs[1].slice(1)]]);
    }
  }
});

test("a work type beside an employer or a date on its line can still be the title", () => {
  for (const title of ["Contract", "Seasonal"]) {
    check([`${title} at Kite Works`, "May 2024 – Present"], [[title, "Kite Works", "May 2024", "Present"]]);
    check([`${title}, Kite Works`, "May 2024 – Present"], [[title, "Kite Works", "May 2024", "Present"]]);
  }
  check(["Seasonal | May 2024 – Present", "Food Bank"], [["Seasonal", "Food Bank", "May 2024", "Present"]]);
});
