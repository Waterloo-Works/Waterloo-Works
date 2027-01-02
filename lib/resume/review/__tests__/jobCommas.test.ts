import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "../parse.ts";

const dates = ["May 2024 – Present", "May 2022 – April 2023"];
const read = (rows: string[]) => parse([["Robin Vale", "Experience", ...rows, "Education", "Northlake University"].join("\n")])
  .workHistory.map((job) => [job.position, job.company, job.startDate]);
const check = (rows: string[], jobs: string[][]) =>
  assert.deepEqual(read(rows), jobs.map((job, i) => [...job, dates[i].split(" – ")[0]]), rows.join(" / "));

type Layout = (title: string, employer: string, date: string) => string[];
const titleFirst: Layout[] = [
  (title, employer, date) => [title, employer, date], (title, employer, date) => [title, `${employer} | ${date}`],
  (title, employer, date) => [title, date, employer], (title, employer, date) => [`${title} | ${date}`, employer],
  (title, employer, date) => [date, title, employer],
];
const employerFirst: Layout[] = titleFirst.map((layout) => (title, employer, date) => layout(employer, title, date));

test("an employer with a city or a division before its place leaves the title to the other line", () => {
  for (const [line, employer] of [
    ["Shopify, Bengaluru, Karnataka, India", "Shopify, Bengaluru"], ["Shopify, Munich, Bavaria, Germany", "Shopify, Munich"],
    ["RBC, Capital Markets, Toronto, Canada", "RBC, Capital Markets"], ["RBC, Capital Markets, Toronto, ON", "RBC, Capital Markets"],
    ["University of Toronto, Department of Physics, Toronto, Ontario, Canada", "University of Toronto, Department of Physics"],
  ]) {
    for (const layout of titleFirst) check(layout("Line Cook", line, dates[0]), [["Line Cook", employer]]);
    for (const layout of [...titleFirst, ...employerFirst]) {
      check(layout("Developer", line, dates[0]), [["Developer", employer]]);
      check([...layout("Developer", line, dates[0]), "• Wrote weekly reports", ...layout("Analyst", line, dates[1])],
        [["Developer", employer], ["Analyst", employer]]);
    }
  }
});

test("an employer with a city before its place is not taken by the next job", () => {
  const [shopify, quill] = ["Shopify, Bengaluru, Karnataka, India", "Quill, Bengaluru, Karnataka, India"];
  check(["Line Cook", dates[0], shopify, "Cashier", dates[1], quill], [["Line Cook", "Shopify, Bengaluru"], ["Cashier", "Quill, Bengaluru"]]);
  for (const first of [[`Developer, Mobile | ${dates[0]}`, shopify], [dates[0], "Developer, Mobile", shopify]]) {
    const second = first.length === 2 ? [`Cashier | ${dates[1]}`, quill] : [dates[1], "Cashier", quill];
    assert.deepEqual(read([...first, ...second]).at(-1), ["Cashier", "Quill, Bengaluru", "May 2022"]);
  }
});

test("a title with a city or a team before its place leaves the employer to the other line", () => {
  for (const [line, title] of [
    ["Software Engineer, Bengaluru, Karnataka, India", "Software Engineer, Bengaluru"],
    ["Software Engineer, Payments, Toronto, Canada", "Software Engineer, Payments"],
  ]) {
    for (const layout of [...titleFirst, ...employerFirst]) check(layout(line, "Shopify", dates[0]), [[title, "Shopify"]]);
  }
  for (const layout of titleFirst) check(layout("Cashier, Munich, Bavaria, Germany", "Shopify", dates[0]), [["Cashier, Munich", "Shopify"]]);
  for (const layout of employerFirst) {
    check([...layout("Developer", "Shopify", dates[0]), ...layout("Cashier, Munich, Bavaria, Germany", "Quill", dates[1])],
      [["Developer", "Shopify"], ["Cashier, Munich", "Quill"]]);
  }
});

test("a title and an employer that share a line before a place are still two names", () => {
  for (const place of ["Toronto, ON", "Toronto, Canada", "Toronto, Ontario, Canada"]) {
    check([`Barista, Quill, ${place}`, dates[0]], [["Barista", "Quill"]]);
    check([`Barista, Quill, ${place}`, dates[0], `Developer, Cedar, ${place}`, dates[1]], [["Barista", "Quill"], ["Developer", "Cedar"]]);
    check([`Developer, Quill | ${place} | ${dates[0]}`, "• Wrote weekly reports"], [["Developer", "Quill"]]);
  }
});

test("a title with a comma is whole beside an employer before a city and country", () => {
  for (const title of ["Software Engineer, Payments", "Vice President, Finance", "Developer, Contract"]) {
    for (const place of ["Ottawa, Canada", "Toronto, Ontario, Canada", "Bengaluru, Karnataka, India"]) {
      const employer = place.startsWith("Bengaluru") ? "Shopify, Bengaluru" : "Shopify";
      for (const line of [`${title} | Shopify, ${place}`, `Shopify, ${place} | ${title}`]) {
        check([`${line} | ${dates[0]}`], [[title, employer]]);
        check([line, dates[0]], [[title, employer]]);
      }
    }
  }
  for (const title of ["Developer, Contract", "Developer, Remote"]) {
    check([`${title} | RBC, Canada | ${dates[0]}`], [[title, "RBC"]]);
  }
});

test("a dash between a name and its dates is not part of the name", () => {
  for (const [line, employer] of [["Shopify, Toronto, ON", "Shopify"], ["Shopify, Ottawa, Canada", "Shopify"], ["Quill, Inc.", "Quill, Inc."], ["Shopify", "Shopify"]]) {
    for (const dash of [" –", " -", " —", "–", ", –"]) {
      for (const rows of [["Developer", `${line}${dash} ${dates[0]}`], ["Developer", `${line}${dash} (${dates[0]})`],
        [`Developer | ${line}${dash} ${dates[0]}`], [`Developer${dash} ${dates[0]}`, line]]) {
        check(rows, [["Developer", employer]]);
      }
      check(["Developer", `${line}${dash} ${dates[0]}`, "Analyst", `${line}${dash} ${dates[1]}`], [["Developer", employer], ["Analyst", employer]]);
    }
  }
});

test("a title and an employer that both have a comma and a place are whole", () => {
  for (const [title, employer, titleRead, employerRead] of [
    ["Developer, Munich, Bavaria, Germany", "Shopify, Munich, Bavaria, Germany", "Developer, Munich", "Shopify, Munich"],
    ["Software Engineer, Payments, Toronto, Canada", "RBC, Capital Markets, Toronto, Canada", "Software Engineer, Payments", "RBC, Capital Markets"],
    ["Software Engineer, Payments, Toronto, ON", "RBC, Capital Markets, Toronto, ON", "Software Engineer, Payments", "RBC, Capital Markets"],
  ]) {
    for (const layout of [...titleFirst, ...employerFirst]) check(layout(title, employer, dates[0]), [[titleRead, employerRead]]);
  }
});

test("an employer with Inc. and another comma leaves the title to the other line", () => {
  for (const employer of ["Fern, Vale & Holt, Inc.", "Booth, Arden and Lyle, LLC", "Quill, Inc., Toronto", "Quill, Inc., Remote", "Quill, Inc., Payments", "Banco Azul, S.A., Lima"]) {
    for (const layout of titleFirst) check(layout("Line Cook", employer, dates[0]), [["Line Cook", employer]]);
    for (const layout of [...titleFirst, ...employerFirst]) {
      check(layout("Developer", employer, dates[0]), [["Developer", employer]]);
      check([...layout("Developer", employer, dates[0]), ...layout("Cashier", "Oak Foods, Ltd., Ottawa", dates[1])],
        [["Developer", employer], ["Cashier", "Oak Foods, Ltd., Ottawa"]]);
    }
  }
  // With no other line to name the job, the same commas still hold an employer and its title.
  for (const line of ["Quill, Inc., Developer", "Developer, Quill, Inc."]) {
    for (const below of [[], ["Toronto"]]) check([line, dates[0], ...below], [["Developer", "Quill, Inc."]]);
  }
});

test("the letters after an employer's comma are not a place", () => {
  for (const letters of ["P.C.", "A.G.", "N.V.", "S.E.", "A.S.", "S.L.", "K.G.", "K.K."]) {
    const employer = `Holt Law, ${letters}`;
    for (const title of ["Developer", "Line Cook"]) {
      for (const line of [`${title} | ${employer}`, `${employer} | ${title}`, `${title} at ${employer}`]) check([`${line} | ${dates[0]}`], [[title, employer]]);
      for (const layout of titleFirst) check(layout(title, employer, dates[0]), [[title, employer]]);
      check([title, `${employer}, Toronto, ON`, dates[0]], [[title, employer]]);
    }
  }
});

test("the letters after a title's comma are not a place", () => {
  for (const title of ["Director, H.R.", "Manager, I.T.", "Coordinator, P.R."]) {
    for (const line of [`${title} | Quill`, `Quill | ${title}`, `${title} at Quill`]) {
      check([`${line} | ${dates[0]}`, "Toronto, ON", `Developer | Cedar | ${dates[1]}`], [[title, "Quill"], ["Developer", "Cedar"]]);
    }
  }
});

test("a title that ends in letters is whole on a line of its own", () => {
  for (const title of ["Manager, HR", "Director, H.R.", "Teaching Assistant, CS"]) {
    for (const layout of [...titleFirst, ...employerFirst]) {
      const jobs = [[title, "Cedar"], ["Barista", "Blue Harbour"]];
      check(layout(title, "Cedar", dates[0]), jobs.slice(0, 1));
      for (const pair of [jobs, [...jobs].reverse()]) check(pair.flatMap(([name, employer], i) => layout(name, employer, dates[i])), pair);
    }
    check([`${title} | Quill, Canada | ${dates[0]}`], [[title, "Quill"]]);
  }
  check(["Developer, TD, Toronto, ON", dates[0]], [["Developer", "TD"]]);
  check(["Manager, HR, Toronto, ON", "Cedar", dates[0]], [["Manager, HR", "Cedar"]]);
  // Only two letters can be a department, as HR is. IBM is the employer.
  for (const rows of [["Developer, IBM", dates[0]], [`Developer, IBM | ${dates[0]}`, "Toronto, ON"]]) check(rows, [["Developer", "IBM"]]);
});

test("a title with a comma is whole beside an employer that ends in letters", () => {
  for (const title of ["Software Engineer, Payments", "Director, H.R."]) {
    for (const employer of ["Holt Law, P.C.", "Banco Azul, S.A."]) {
      for (const end of ["", " (Remote)", ", Hybrid", ", Canada"]) {
        for (const line of [`${title} | ${employer}${end}`, `${employer}${end} | ${title}`]) check([`${line} | ${dates[0]}`], [[title, employer]]);
      }
    }
  }
});

test("a title that keeps its comma is as good a name as one without", () => {
  const places = (rows: string[]) => [...rows, "Ottawa, Canada"];
  for (const title of ["Manager, HR", "Director, H.R.", "Developer"]) {
    check([...places([title, "Quill", dates[0]]), ...places(["Barista", "Cedar", dates[1]])], [[title, "Quill"], ["Barista", "Cedar"]]);
  }
  // Without a known title the comma makes a list, even of two names below a title.
  check(["Line Cook", dates[0], "Oak Grill, India", "Python, SQL, Docker"], [["Line Cook", "Oak Grill"]]);
  check(["Oak Grill, Portland, OR", dates[0], "Team Lead", "Python, SQL"], [["Team Lead", "Oak Grill"]]);
  // A city below a whole pair of names is not the employer.
  check(["Director, H.R. | Holt Law, P.C.", dates[0], "Toronto"], [["Director, H.R.", "Holt Law, P.C."]]);
});

test("a line with two commas below a job is not its title", () => {
  for (const line of ["Jane Doe, Store Manager, Oak Grill", "Team Lead, Python, SQL"]) {
    for (const layout of titleFirst) {
      check([...layout("Line Cook", "Oak Grill", dates[0]), line], [["Line Cook", "Oak Grill"]]);
      check([...layout("Line Cook", "Oak Grill", dates[0]), line, ...layout("Barista", "Cedar", dates[1]), line],
        [["Line Cook", "Oak Grill"], ["Barista", "Cedar"]]);
    }
  }
});

test("an employer that ends in letters is read below a job that starts with its employer", () => {
  for (const employer of ["Holt Law, P.C.", "Banco Azul, S.A."]) {
    for (const title of ["Software Engineer", "Line Cook"]) {
      for (const layout of [...titleFirst, (name: string, company: string, date: string) => [`${name} | ${company} | ${date}`]]) {
        check(["Cedar", "Developer", dates[0], ...layout(title, employer, dates[1])], [["Developer", "Cedar"], [title, employer]]);
      }
    }
  }
});

const teams = ["Kite Works, Toronto, ON", "Department of Computer Science, Waterloo, ON", "Patio, Austin, TX"];
const pairs = [["Developer", "Quill"], ["Research Assistant", "University of Waterloo"], ["Line Cook", "Oak Grill"]];

test("a team or an office with its place names nothing beside a title and its employer", () => {
  for (const team of teams) for (const [i, [title, employer]] of pairs.entries()) for (const separator of [", ", " | ", " – ", " at "]) {
    const names = title + separator + employer;
    for (const layout of [
      (line: string, date: string) => [line, team, date], (line: string, date: string) => [line, `${team} | ${date}`],
      (line: string, date: string) => [line, `${team}, ${date}`], (line: string, date: string) => [line, `${team} – ${date}`],
      (line: string, date: string) => [`${team} | ${date}`, line],
    ]) {
      const [nextTitle, nextEmployer] = pairs[(i + 1) % pairs.length];
      check(layout(names, dates[0]), [[title, employer]]);
      check([...layout(names, dates[0]), ...layout(nextTitle + separator + nextEmployer, dates[1])], [[title, employer], [nextTitle, nextEmployer]]);
    }
  }
});

test("a team beside the dates leaves the title and the employer on the lines above it", () => {
  for (const team of teams) for (const [title, employer] of pairs.slice(0, 2)) {
    check([title, employer, `${team} | ${dates[0]}`], [[title, employer]]);
    check([`${title}, Austin, TX`, employer, `${team} | ${dates[0]}`], [[title, employer]]);
    check([title, employer, `${team} | ${dates[0]}`, "Barista", "Cedar", `${team} | ${dates[1]}`], [[title, employer], ["Barista", "Cedar"]]);
  }
});

test("a name before a city and its state is the employer when no other line has one", () => {
  for (const employer of ["University of Waterloo", "Kite Works"]) for (const end of [" | ", ", ", " – "]) {
    const line = `${employer}, Waterloo, ON${end}${dates[0]}`;
    for (const title of ["Developer", "Line Cook"]) check([title, line], [[title, employer]]);
    check([line, "Developer"], [["Developer", employer]]);
  }
  // An unrelated line with two names takes the place of no employer.
  for (const line of ["Line Cook | Quill, Toronto, ON", "Quill, Canada | Line Cook, Toronto, ON"]) {
    check([`${line} | ${dates[0]}`, "Jane Doe, Manager"], [["Line Cook", "Quill"]]);
  }
  for (const place of [" | Toronto, ON", " – Toronto, ON", ", Toronto, Ontario, Canada"]) {
    check(["Internship", `Quill${place} | ${dates[0]}`, "Jane Doe, Manager"], [["Internship", "Quill"]]);
  }
});
