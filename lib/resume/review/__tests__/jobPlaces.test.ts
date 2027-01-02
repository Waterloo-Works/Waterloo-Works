import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "../parse.ts";
import { jobNames, orders, threeJobs, threeNames } from "./markedJobs.ts";
import { checkNames, placesInFull, written } from "./employerRows.ts";

test("the length beside or under a job's dates is never its employer", () => {
  for (const length of [
    "(1 year 3 months)", "(8 months)", "(less than a year)", "(12 weeks)", "(2 yrs, 1 mo.)", "· 1 yr 3 mos", ", 1 year and 3 months",
  ]) {
    for (const order of orders) {
      const beside = threeJobs.flatMap(([title, employer, date]) => order.map((i) => [title, employer, date + " " + length][i]));
      assert.deepEqual(jobNames(beside), threeNames, beside.join(" / "));
    }
    assert.deepEqual(jobNames(written((title, employer, date) => [`${title} at ${employer} | ${date} ${length}`])), threeNames, length);
    const under = written((title, employer, date) => [employer, title, date, length.replace(/^[·,] /, "")]);
    assert.deepEqual(jobNames(under), threeNames, length);
  }
  const linkedin = written((title, employer, date, i) => [employer, title, `${date} (1 year 3 months)`, placesInFull[i]]);
  assert.deepEqual(jobNames([...linkedin, "Page 1 of 2"]), threeNames);
  assert.deepEqual(jobNames(["Kite Works", "1 year 3 months", "Developer", "2024 – Present (8 months)"]), threeNames.slice(0, 1));
  assert.deepEqual(jobNames(["- 2024 – Present (8 months)", "Developer", "Kite Works"]), threeNames.slice(0, 1));
  assert.deepEqual(jobNames(["Developer", "52 Weeks Bakery", "2024 – Present"]), ["Developer, 52 Weeks Bakery, 2024"]);
});

test("brackets around a job's dates leave nothing in its employer", () => {
  assert.deepEqual(jobNames(written((title, employer, date) => [`${title} at ${employer} (${date})`])), threeNames);
  assert.deepEqual(jobNames(written((title, employer, date) => [title, employer, `(${date} · 1 year 3 months)`])), threeNames);
});

test("an employer that ends in Inc. or initials is read with its whole name", () => {
  for (const end of [" Inc.", ", Inc.", " Ltd.", " Ltée.", " Co.", " Corp.", ", LLC", ", LP", " S.A.", " & Bros."]) {
    const names = threeNames.map((name) => name.replace(/, (\d+)$/, `${end}, $1`));
    for (const order of orders) {
      const rows = threeJobs.flatMap(([title, employer, date]) => order.map((i) => [title, employer + end, date][i]));
      assert.deepEqual(jobNames(rows), names, rows.join(" / "));
    }
    assert.deepEqual(jobNames(written((title, employer, date) => [`${title}, ${employer}${end} | ${date}`])), names, end);
  }
  assert.deepEqual(jobNames(["Developer", "Built billing tools.", "2024 – Present"]), []);
});

test("an employer loses the place after it", () => {
  for (const place of [
    "Toronto, ON", "Vancouver, B.C.", "Toronto, Ontario", "Montréal, Québec, Canada", "Toronto, ON, Canada", "New York, NY",
    "Austin, Texas, United States", "Austin, Texas, U.S.A.", "San Francisco, CA, USA", "Toronto, ON, CA", "London, England, UK",
    "Greater Toronto Area", "Toronto, ON (Hybrid)",
  ]) {
    for (const order of orders) {
      const rows = threeJobs.flatMap(([title, employer, date]) => order.map((i) => [title, `${employer}, ${place}`, date][i]));
      assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
    }
    const joined = written((title, employer, date) => [`${title}, ${employer}, ${place} | ${date}`]);
    assert.deepEqual(jobNames(joined), threeNames, place);
    assert.deepEqual(jobNames(written((title, employer, date) => [`${title} at ${employer}, ${place}, ${date}`])), threeNames, place);
  }
  const unsplit = jobNames(["Developer, Kite Works Inc., Ontario | 2024 – Present"]);
  assert.deepEqual(unsplit, ["Developer, Kite Works Inc., 2024"]);
  const incorporated = ["Developer", "Kite Works, Inc., Toronto, ON", "2024 – Present", "Intern", "Walnut Press Ltd., Canada", "2022 – 2023"];
  assert.deepEqual(jobNames(incorporated), ["Developer, Kite Works, Inc., 2024", "Intern, Walnut Press Ltd., 2022"]);
  const review = parse(["Experience\nDeveloper - Kite Works, Toronto, ON | 2024 – Present"]);
  assert.equal(review.workHistory[0].company, "Kite Works");
  assert.equal(review.workHistory[0].location, "Toronto, ON");
});

test("a place on its own line is never an employer and never parts a job", () => {
  for (const place of [
    "Toronto, ON", "Vancouver, B.C.", "Toronto, Ontario", "Montréal, Québec, Canada", "New York, New York", "Washington, D.C.",
    "Bengaluru, Karnataka, India", "Berlin, Germany", "Singapore", "Hong Kong SAR", "Greater Toronto Area", "Toronto, Canada Area",
    "Toronto, ON, CA", "Remote", "Toronto, ON (Hybrid)", "Los Angeles, C.A.",
    "Adelaide, S.A.", "Cape Town, S.A",
  ]) {
    for (const layout of [
      (title: string, employer: string, date: string) => [employer, place, title, date],
      (title: string, employer: string, date: string) => [employer, title, place, date],
      (title: string, employer: string, date: string) => [employer, title, date, place],
      (title: string, employer: string, date: string) => [title, employer, place, date],
      (title: string, employer: string, date: string) => [title, employer, date, place],
      (title: string, employer: string, date: string) => [title, date, employer, place],
      (title: string, employer: string, date: string) => [date, place, title, employer],
      (title: string, employer: string, date: string) => [`${title} at ${employer}`, place, date],
      (title: string, employer: string, date: string) => [`${employer} | ${place}`, title, date],
      (title: string, employer: string, date: string) => [employer, title, `${date} | ${place}`],
      (title: string, employer: string, date: string) => [employer, title, `${date}, ${place}`],
    ]) assert.deepEqual(jobNames(written(layout)), threeNames, layout("", "", "").join(" / "));
  }
});

test("a place between a job's lines never replaces the employer on the other side", () => {
  const layouts: ((title: string, employer: string, date: string, place: string) => string[])[] = [
    (title, employer, date, place) => [title, `${date} | ${place}`, employer],
    (title, employer, date, place) => [title, `${place}, ${date}`, employer],
    (title, employer, date, place) => [title, date, place, employer],
    (title, employer, date, place) => [title, place, date, employer],
    (title, employer, date, place) => [`${title} | ${place}`, date, employer],
    (title, employer, date, place) => [employer, `${date} | ${place}`, title],
  ];
  const same = [
    "Toronto, Ontario, Canada", "Toronto, Ontario", "Ontario, Canada", "Atlanta, Georgia", "Greater Toronto Area",
    "San Francisco Bay Area, United States", "Singapore", "Toronto, Ontario (Hybrid)", "Toronto, ON",
  ].map((place) => [place, place, place]);
  const mixed = [["Toronto, Ontario, Canada", "San Francisco Bay Area", "Berlin, Germany"], ["Pune, India", ...placesInFull.slice(1)]];
  for (const places of [...same, ...mixed]) for (const length of ["", " (1 year)"]) for (const below of [[], ["• Built a billing service"]]) {
    for (const layout of layouts) {
      const rows = written((title, employer, date, i) => [...layout(title, employer, date + length, places[i]), ...below]);
      assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
    }
  }
});

test("a province after the employer leaves it the employer above a line of a description", () => {
  const lines = ["React, TypeScript, Node", "Built billing tools for shops", "Worked with the lead at Oak Inc.", "Pune, India"];
  for (const place of ["Ontario", "Ontario, Canada", "California, United States"]) for (const line of lines) {
    for (const rows of [
      written((title, employer, date) => [title, `${employer}, ${place}`, date, line]),
      written((title, employer, date) => [`${employer}, ${place}`, title, date, line]),
    ]) assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
  }
  const wrapped = ["• Worked on billing with the", "wider team"];
  const rows = written((title, employer, date) => [title, date, `${employer}, Ontario`, ...wrapped]);
  assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
  // "Oak & Ash" cannot be a city, so this file mixes an employer that is clear with two that are not.
  const clearFirst = rows.map((row) => row.replace("Kite Works", "Oak & Ash"));
  assert.deepEqual(jobNames(clearFirst), ["Developer, Oak & Ash, 2024", ...threeNames.slice(1)]);
});

test("a first job without an employer never takes the next one's from past its place", () => {
  const later = [["Kite Works", "Intern", "2022 – 2023", "Montreal, QC"], ["Walnut Press", "Designer", "2020 – 2021", "Waterloo, ON"]];
  const names = ["Intern, Kite Works, 2022", "Designer, Walnut Press, 2020"];
  for (const above of [[], ["Siemens, B.C."]]) for (const length of ["", " (1 year)"]) for (const count of [1, 2]) {
    const jobs = [[...above, "Developer", "2024 – Present", "Toronto, ON"], ...later.slice(0, count)];
    const rows = jobs.flat().map((row) => (/^20/.test(row) ? row + length : row));
    assert.deepEqual(jobNames(rows), names.slice(0, count), rows.join(" / "));
    const marked = rows.map((row) => (/^20/.test(row) ? `- ${row}` : row));
    assert.deepEqual(jobNames(marked), names.slice(0, count), marked.join(" / "));
  }
  const first = ["Developer", "2024 – Present"];
  assert.deepEqual(jobNames([...first, ...later.flat()]), names);
  const [second, [employer, title, date, place]] = later;
  assert.deepEqual(jobNames([...first, ...second, employer, place, title, date, place]), names);
  // A line after the last date shows that every employer stands below its place, whether or not it can be read.
  const below = written((title, employer, date) => [title, date, "Toronto, ON", employer]);
  assert.deepEqual(jobNames([...below.slice(0, -1), "Yahoo!"]), threeNames.slice(0, 2));
  assert.deepEqual(jobNames(["Barista", ...below.slice(1)]), ["Barista, Kite Works, 2024", ...threeNames.slice(1)]);
  // So does an employer right under its date.
  const beside = written((title, employer, date, i) => [title, date, ...(i < 2 ? [employer] : []), "Toronto, ON"]);
  assert.deepEqual(jobNames(beside), threeNames.slice(0, 2));
  // A dated bullet after the last employer does not hide that line.
  for (const layout of [
    (title: string, employer: string, date: string) => [date, title, employer],
    (title: string, employer: string, date: string) => [title, date, "Toronto, ON", employer],
  ]) {
    const listed = written((title, employer, date) => [...layout(title, employer, date), "• Dean's List, 2018 – 2019"]);
    assert.deepEqual(jobNames(listed), threeNames, listed.join(" / "));
  }
});

test("a title loses the place after it, and the job keeps its employer", () => {
  for (const place of ["Toronto, ON", "Toronto, Ontario, Canada", "Berlin, Germany", "Canada", "Greater Toronto Area"]) {
    assert.deepEqual(jobNames(written((title, employer, date) => [`${title}, ${place}`, employer, date])), threeNames, place);
    assert.deepEqual(jobNames(written((title, employer, date) => [employer, `${title} | ${place}`, date])), threeNames, place);
  }
});

// "Kite Works, Canada" reads like "Toronto, Canada", so the lines around it decide.
test("a name before a country is an employer where the job has no other", () => {
  for (const country of ["Canada", "India", "Toronto, Canada", "Ontario"]) {
    for (const order of orders) {
      const rows = threeJobs.flatMap(([title, employer, date]) => order.map((i) => [title, `${employer}, ${country}`, date][i]));
      assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
    }
    const described = written((title, employer, date) => [title, `${employer}, ${country}`, date, "Built billing tools for shops"]);
    assert.deepEqual(jobNames(described), threeNames, country);
  }
  for (const country of ["Canada", "Toronto, Canada"]) {
    assert.deepEqual(jobNames(written((title, employer, date) => [`${title}, ${employer}, ${country} | ${date}`])), threeNames);
  }
  const mixed = ["Developer", "Kite Works", "2024 – Present", "Intern", "Walnut Press, Canada", "2022 – 2023"];
  assert.deepEqual(jobNames(mixed), threeNames.slice(0, 2));
});

test("a name before a country is an employer with a place on a line beside it", () => {
  const places = ["Toronto, Canada", "Pune, India", "Toronto, Ontario"];
  const beside: Record<string, (title: string, employer: string, date: string, place: string) => string[]> = {
    "title, employer, date, place": (title, employer, date, place) => [title, employer, date, place],
    "employer, title, date, place": (title, employer, date, place) => [employer, title, date, place],
    "title, employer, place, date": (title, employer, date, place) => [title, employer, place, date],
    "employer, title, place, date": (title, employer, date, place) => [employer, title, place, date],
    "employer, place, title, date": (title, employer, date, place) => [employer, place, title, date],
    "title, date, employer, place": (title, employer, date, place) => [title, date, employer, place],
    "title | date, employer, place": (title, employer, date, place) => [`${title} | ${date}`, employer, place],
    "employer | date, title, place": (title, employer, date, place) => [`${employer} | ${date}`, title, place],
    "title at employer | date, place": (title, employer, date, place) => [`${title} at ${employer} | ${date}`, place],
  };
  for (const [name, layout] of Object.entries(beside)) {
    for (const count of [1, 2, 3]) {
      const rows = written((title, employer, date, i) => layout(title, `${employer}, Canada`, date, places[i]));
      const size = rows.length / 3;
      checkNames(rows.slice(0, count * size), threeNames.slice(0, count), `${name}: ${count}`);
    }
  }
  const once = written((title, employer, date, i) => [title, `${employer}, Canada`, date, ...(i === 1 ? ["Pune, India"] : [])]);
  checkNames(once, threeNames);
});

test("an unfamiliar title and the jobs around it each keep their employer", () => {
  const [developer, intern] = threeNames;
  const around: [string[], string[]][] = [
    [["Developer", "Kite Works, Canada", "2024 – Present", "Barista", "Fern Cafe, Canada", "2019 – 2020"], [developer, "Barista, Fern Cafe, 2019"]],
    [["Barista", "Fern Cafe, Canada", "2024 – Present", "Intern", "Walnut Press, Canada", "2022 – 2023"], ["Barista, Fern Cafe, 2024", intern]],
    [["Kite Works, Canada", "2024 – Present", "Developer", "Fern Cafe, Canada", "2019 – 2020", "Barista"], [developer, "Barista, Fern Cafe, 2019"]],
    [["Fern Cafe, Pune, India", "Barista | 2024 – Present", "Walnut Press, Canada", "Intern | 2022 – 2023"], ["Barista, Fern Cafe, 2024", intern]],
    [["Developer at Kite Works, Pune, India | 2024 – Present", "Barista at Fern Cafe, Canada | 2019 – 2020"], [developer, "Barista, Fern Cafe, 2019"]],
    [["Northlake University, Canada", "Barista | 2024 – Present", "Walnut Press, Canada", "Intern | 2022 – 2023"], ["Barista, Northlake University, 2024", intern]],
    [["Northlake University, Canada | 2024 – Present", "Barista", "Walnut Press, Canada | 2022 – 2023", "Intern"], ["Barista, Northlake University, 2024", intern]],
    [["Developer", "Kite Works, Canada", "2024 – Present", "Barista", "Kite Works, Canada", "2019 – 2020"], [developer, "Barista, Kite Works, 2019"]],
  ];
  for (const [rows, names] of around) assert.deepEqual(jobNames(rows), names, rows.join(" / "));
});

test("a wrapped line that ends in a place leaves every job its employer", () => {
  for (const place of ["", ", Canada", ", Pune, India"]) {
    for (const end of ["team in Toronto, Ontario", "partners in Pune, India.", "Toronto, Canada"]) {
      const rows = written((title, employer, date) => [title, employer + place, date, "• Opened the new office with our", end]);
      assert.deepEqual(jobNames(rows), threeNames, `${place} / ${end}`);
      assert.deepEqual(jobNames(rows.slice(0, 5)), threeNames.slice(0, 1), `${place} / ${end}`);
    }
  }
});

test("neither line of a wrapped description that names a job is part of a job beside it", () => {
  const wraps = [
    ["• Coordinated the 2024 – 2025 rollout with the", "Lead Designer at Bay Studio"],
    ["• Worked with the 2024 – 2025", "lead designer at Bay Studio"],
    ["• Coordinated the 2024 – 2025 rollout with the", "lead designer, Bay Studio, Canada"],
  ];
  const files = [
    threeJobs.flatMap(([title, employer, date], i) => [date, `${title} at ${employer}`, ...wraps[i]]),
    threeJobs.flatMap(([title, employer, date], i) => [`${employer} | ${date}`, title, ...wraps[2 - (i % 2)]]),
  ];
  for (const rows of files) assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
});

test("a line below the job never replaces an employer that a place follows", () => {
  const first = threeNames.slice(0, 1);
  const [skills, prose, role] = ["Python, SQL", "Built billing tools for shops", "Worked with the lead at Oak Inc."];
  for (const employer of ["Kite Works, Canada", "Kite Works, Pune, India"]) {
    for (const [rows, lines] of [
      [["2024 – Present", "Developer", employer], [skills, prose, role]],
      [["Developer | 2024 – Present", employer], [skills, prose, role]],
      [["Developer", `${employer} | 2024 – Present`], [skills, prose]],
      [[employer, "Developer | 2024 – Present"], [skills, prose]],
      [["2024 – Present", employer, "Developer"], [prose, role]],
      [[`Developer, ${employer} | 2024 – Present`], [prose, role]],
    ]) for (const line of lines) checkNames([...rows, line], first);
  }
  const school = ["2024 – Present", "Northlake University, Pune, India", "Developer", "Python, SQL"];
  assert.deepEqual(jobNames(school), ["Developer, Northlake University, 2024"]);
});

test("a name that could be a city and one that could not are read in the same resume", () => {
  const place = ["Developer | 2024 – Present", "Kite Works", "Toronto, Ontario", "Intern | 2022 – 2023", "Walnut Press", "Toronto, Canada"];
  assert.deepEqual(jobNames(place), threeNames.slice(0, 2));
  const names = ["Kite Works, Canada", "Developer | 2024 – Present", "Walnut & Ash, Canada", "Intern | 2022 – 2023"];
  assert.deepEqual(jobNames(names), ["Developer, Kite Works, 2024", "Intern, Walnut & Ash, 2022"]);
  const between = written((title, employer, date) => [`${title} | ${date}`, "Toronto, ON", employer, "Pune, India"]);
  assert.deepEqual(jobNames(between), threeNames);
});

test("a job with its lines in another order than the first job's keeps its employer", () => {
  for (const place of ["Toronto, Canada", "Toronto, Ontario"]) for (const country of [", Canada", ", Pune, India"]) {
    const rows = ["Developer", "Cedar", "2024 – Present", place, `Quill${country}`, "Intern", "2022 – 2023", place];
    assert.deepEqual(jobNames(rows), ["Developer, Cedar, 2024", "Intern, Quill, 2022"], rows.join(" / "));
  }
  // The first employer cannot be read, so the file seems to start with a title.
  const unread = ["Yahoo!", "Developer", "2024 – Present", "Quill, Canada", "Intern", "2022 – 2023"];
  assert.deepEqual(jobNames(unread), ["Intern, Quill, 2022"]);
  assert.deepEqual(jobNames([...unread, "Blue Harbour, Canada", "Analyst", "2020 – 2021"]), ["Intern, Quill, 2022", "Analyst, Blue Harbour, 2020"]);
  // Every employer could be a place, and the reader knows no title.
  const unknown = ["Blue Harbour", "Quill", "Cedar"].flatMap((name, i) => [`${name}, Canada`, "Cashier", "Toronto, Ontario", ["2024 – Present", "2022 – 2023", "2020 – 2021"][i]]);
  assert.deepEqual(jobNames(unknown), ["Cashier, Blue Harbour, 2024", "Cashier, Quill, 2022", "Cashier, Cedar, 2020"]);
  // The reader does not know Cashier as a title, and Tutor Doctor is an employer.
  for (const first of [["Cedar", "Cashier"], ["Cashier", "Tutor Doctor"]])
    assert.deepEqual(jobNames([...first, "2024 – Present", "Developer", "Quill, Canada", "2022 – 2023"]).slice(1), ["Developer, Quill, 2022"]);
});
