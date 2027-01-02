import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "../parse.ts";
import { jobNames, threeJobs, threeNames } from "./markedJobs.ts";
import { checkNames, written } from "./employerRows.ts";

test("a place above the title is not the employer below it", () => {
  for (const employer of ["Kite Works", "Kite & Ash, Canada", "EY", "UN", "United Nations", "European Union"]) {
    const rows = ["Toronto, Canada", "Developer", employer, "2024 – Present"];
    assert.deepEqual(jobNames(rows), [`Developer, ${employer.split(",")[0]}, 2024`]);
  }
});

test("a name after \"at\" is the employer whatever line sits beside the job", () => {
  for (const employer of ["Kite Works, Canada", "Kite Works, Pune, India"]) {
    const first = threeNames.slice(0, 1);
    assert.deepEqual(jobNames([`Developer at ${employer} | 2024 – Present`, "React, TypeScript, Node"]), first);
    assert.deepEqual(jobNames(["Selected roles", "2024 – Present", `Developer @ ${employer}`]), first);
  }
});

test("an employer that ends in initials after a comma is not lost to a place", () => {
  for (const employer of ["Skyline Motors, S.A.", "Birch Bank, N.A.", "Global Plastics, B.V.", "First Valley, L.P."]) {
    const name = [`Developer, ${employer}, 2024`];
    for (const rows of [
      [`Developer at ${employer} | 2024 – Present`], [`Developer @ ${employer}`, "2024 – Present"],
      [`${employer} | Developer | 2024 – Present`], [`Developer | ${employer}`, "2024 – Present"],
      ["Developer", `${employer}, Canada`, "2024 – Present"], [`${employer}, Canada`, "Developer", "2024 – Present"],
      [`Developer at ${employer}, Toronto, ON | 2024 – Present`], [employer + ", ON", "Developer", "2024 – Present"],
      [`Developer at ${employer} | 2024 – Present`, "Python, SQL"], [`Developer | ${employer}`, "2024 – Present", "Python, SQL"],
      [`Developer at ${employer}`, "2024 – Present", "Built billing tools for shops"],
      ["Developer", employer, "2024 – Present"], [employer, "Developer", "2024 – Present"], [`Developer at ${employer}`, "Toronto, Canada", "2024 – Present"],
    ]) assert.deepEqual(jobNames(rows), name, rows.join(" / "));
    const beside = ["2024 – Present", `Developer, ${employer}`, "Intern | Walnut Press", "2022 – 2023"];
    assert.deepEqual(jobNames(beside), [...name, threeNames[1]], beside.join(" / "));
  }
  const capital = written((title, employer, date) => [title, date, employer, "Washington, D.C."]);
  assert.deepEqual(jobNames(["Selected roles", ...capital]), threeNames);
  const university = ["Developer", "University of British Columbia, B.C.", "2024 – Present"];
  assert.deepEqual(jobNames(university), ["Developer, University of British Columbia, 2024"]);
});

test("a place that ends in initials never replaces the employer on another line of its job", () => {
  const [first, second] = ["Stirling, S.A.", "Adelaide, S.A."];
  const names = ["Developer, Chestnut Works, 2022", "Intern, Maple Systems, 2019"];
  for (const layout of [
    (title: string, place: string, date: string, employer: string) => [title, place, date, employer],
    (title: string, place: string, date: string, employer: string) => [title, `${place} | ${date}`, employer],
    (title: string, place: string, date: string, employer: string) => [title, `${date} | ${place}`, employer],
    (title: string, place: string, date: string, employer: string) => [place, title, date, employer],
    (title: string, place: string, date: string, employer: string) => [place, `${title} | ${date}`, employer],
    (title: string, place: string, date: string, employer: string) => [employer, place, date, title],
    (title: string, place: string, date: string, employer: string) => [employer, `${date} | ${place}`, title],
  ]) {
    const job = layout("Developer", first, "2022 – Present", "Chestnut Works");
    for (const place of [first, second, "Toronto, ON"]) {
      const rows = [...job, ...layout("Intern", place, "2019 – 2021", "Maple Systems")];
      assert.deepEqual(jobNames(rows), names, rows.join(" / "));
    }
    assert.deepEqual(jobNames(job), names.slice(0, 1), job.join(" / "));
  }
});

test("an employer that ends in initials is read beside jobs whose employers do not", () => {
  const [first, second] = [["Developer", "Skyline Motors, S.A.", "2022 – Present"], ["Intern", "Maple Systems", "2019 – 2021"]];
  const names = ["Developer, Skyline Motors, S.A., 2022", "Intern, Maple Systems, 2019"];
  for (const order of [[0, 1, 2], [1, 0, 2], [0, 2, 1], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const [a, b] = [first, second].map((job) => order.map((i) => job[i]));
    assert.deepEqual(jobNames([...a, ...b]), names, order.join());
    assert.deepEqual(jobNames([...b, ...a]), names.toReversed(), order.join());
  }
});

test("a promotion or an employer that cannot be read leaves each job beside it its employer", () => {
  const place = "Toronto, Ontario, Canada";
  const layouts = [
    (employer: string, title: string, date: string, where: string) => [employer, title, date, where],
    (employer: string, title: string, date: string, where: string) => [employer, title, where, date],
    (employer: string, title: string, date: string, where: string) => [employer, title, [date, where].filter(Boolean).join(" | ")],
    (employer: string, title: string, date: string, where: string) => [employer, [title, where].filter(Boolean).join(" | "), date],
  ];
  const odd = [
    ["Maple Systems", "Team Lead", "2018 – 2019", place, "", "Analyst", "2016 – 2017", place],
    ["Maple Systems", "Team Lead", "2018 – 2019", "", "", "Analyst", "2016 – 2017", place],
    ["Maple Systems", "Team Lead", "2018 – 2019", place, "", "Analyst", "2016 – 2017", ""],
    ["Maple Systems", "Team Lead", "2018 – 2019", "", "", "Analyst", "2016 – 2017", ""],
    ["Maple Systems\n3 years 2 months", "Team Lead", "2018 – 2019", place, "", "Analyst", "2016 – 2017", place],
    ["Yahoo!", "Team Lead", "2018 – 2019", place],
    ["The President's Office", "Team Lead", "2018 – 2019", place],
    ["Siemens, B.C.", "Team Lead", "2018 – 2019", place],
  ];
  const jobs = threeJobs.slice(0, 2).map(([title, employer, date]) => [employer, title, date, place]);
  for (const layout of layouts) for (const length of ["", " (1 year 3 months)"]) for (const entry of odd) for (const count of [1, 2]) {
    const write = ([employer, title, date, where]: string[]) => layout(employer, title, date + length, where);
    const beside = [entry.slice(0, 4), entry.slice(4)].filter((job) => job.length);
    // "Siemens, B.C." reads as a place, so above the other jobs it leaves the section without an employer to open it.
    for (const at of [0, 1, 2].slice(entry[0] === "Siemens, B.C." ? 1 : 0, count + 1)) {
      const rows = jobs.slice(0, count).toSpliced(at, 0, ...beside).flatMap(write).join("\n").split("\n").filter(Boolean);
      const names = jobNames(rows);
      assert.deepEqual(threeNames.slice(0, count).filter((name) => !names.includes(name)), [], `${rows.join(" / ")}: ${names.join("; ")}`);
    }
  }
  const two = ["Kite Works", "Developer", "2024 – Present", place, "Yahoo!", "Team Lead", "2018 – 2019", "Ottawa, Ontario, Canada"];
  const roles = ["Kite Works", "2 years 3 months", "Developer", "2024 – Present", place, "Intern", "2022 – 2023", "Ottawa, Ontario, Canada"];
  for (const rows of [two, roles]) assert.deepEqual(jobNames(rows), threeNames.slice(0, 1));
  for (const end of ["\n", " | "]) {
    const rows = [["Yahoo!", "Team Lead", "2018 – 2019"], ...jobs].flatMap(([employer, title, date]) => [employer, place, title + end + date]);
    assert.deepEqual(jobNames(rows.join("\n").split("\n")).slice(-2), threeNames.slice(0, 2), rows.join(" / "));
  }
  const initials = ["Skyline Motors, S.A.", "Designer", "2024 – Present", place, ...roles.slice(0, 1), ...roles.slice(2)];
  assert.deepEqual(jobNames(initials), ["Designer, Skyline Motors, S.A., 2024", threeNames[0]]);
});

test("a line of a description never replaces the employer above or below it", () => {
  for (const country of ["Canada", "Toronto, Canada"]) for (const line of ["React, TypeScript, Node", "wider team", "Opened the store in Toronto"]) {
    for (const [layout, write] of Object.entries({
      "employer first": (title: string, employer: string, date: string) => [employer, title, date, line],
      "dates beside the title": (title: string, employer: string, date: string) => [employer, `${title} | ${date}`, line],
      "title first": (title: string, employer: string, date: string) => [title, employer, date, line],
    })) for (const first of ["Kite Works", "Northlake University"]) {
      const rows = [...write("Developer", `${first}, ${country}`, "2024 – Present"), ...write("Intern", `Walnut Press, ${country}`, "2022 – 2023")];
      checkNames(rows, [`Developer, ${first}, 2024`, threeNames[1]], `${layout}: ${rows.join(" / ")}`);
    }
  }
  const below = [
    ["Maple Systems", "Greater Toronto Area", "2026 – Present", "Analyst"], ["Kite Works", "Greater Toronto Area", "2024 – 2025", "Developer"],
    ["Walnut Press", "Berlin, Germany", "2022 – 2023", "Intern"], ["Fern Labs", "Toronto, ON, Canada", "2020 – 2021", "Designer"],
  ];
  assert.ok(jobNames(below.flat()).includes(threeNames[2]));
  // The first description names a job of its own.
  const sentences = [
    "Maple Systems, UK", "Team Lead | 2026 – Present", "Worked with the lead at Oak Inc.", "Kite Works, Canada", "Developer | 2024 – 2025",
    "Opened the store in Toronto", "Walnut Press, Canada", "Intern | 2022 – 2023", "Built billing tools for shops",
  ];
  assert.deepEqual(jobNames(sentences).slice(1), threeNames.slice(0, 2));
  const dated = [
    "Team Lead", "Maple Systems | 2026 – Present", "Worked with the lead at Oak Inc.", "Developer", "Kite Works, Canada | 2024 – 2025",
    "Opened the store in Toronto", "Intern", "Walnut Press, Canada | 2022 – 2023", "Opened the store in Toronto",
  ];
  assert.deepEqual(jobNames(dated).slice(1), threeNames.slice(0, 2));
});

test("a place after \"at\" never replaces the job's employer", () => {
  for (const place of [
    "Toronto, ON", "Vancouver, B.C.", "Vancouver, B.C., Canada", "Washington, D.C.", "Remote",
    "Los Angeles, C.A.", "Boston, M.A.", "Austin, T.X.", "Portland, O.R.", "Toronto, O.N.",
  ]) {
    const title = `Developer at ${place}`;
    for (const rows of [
      [title, "Kite Works | 2024 – Present"], [title, "Kite Works", "2024 – Present"], ["Kite Works", title, "2024 – Present"],
      [`${title} | Kite Works | 2024 – Present`], [`${title} | 2024 – Present`, "Kite Works"], [title, "2024 – Present", "Kite Works"],
      [title, "Kite Works | 2024 – Present", `Intern at ${place}`, "Walnut Press | 2022 – 2023"],
      [`${title} | Kite Works | 2024 – Present`, `Intern at ${place} | Walnut Press | 2022 – 2023`],
    ]) assert.deepEqual(jobNames(rows), threeNames.slice(0, rows.join().includes("Intern") ? 2 : 1), rows.join(" / "));
  }
  for (const place of ["Toronto, ON", "Vancouver, B.C."]) assert.deepEqual(jobNames([`Developer at ${place} | 2024 – Present`]), []);
});

test("a place, office or duty beside the job never replaces an employer named after \"at\"", () => {
  const name = ["Developer, Maple Labs, 2024"];
  for (const country of ["UK", "US"]) {
    const title = `Developer at Maple Labs, ${country}`;
    for (const beside of ["Belfast", "Reading", "Berkshire", "Head office"]) {
      for (const rows of [
        [`${title} | 2024 – Present`, beside], [title, "2024 – Present", beside], [title, beside, "2024 – Present"],
        [title, `${beside} | 2024 – Present`], ["Selected roles", `${title} | 2024 – Present`, beside],
      ]) assert.deepEqual(jobNames(rows), name, rows.join(" / "));
    }
    const duty = "● Built billing tools";
    assert.deepEqual(jobNames([`${title} | 2024 – Present`, duty]), name);
    assert.deepEqual(jobNames([title, "2024 – Present", duty]), name);
    assert.deepEqual(jobNames(["Selected roles", `${title} | 2024 – Present`, duty]), name);
    // A date inside a marked description cannot date the undated pair above it.
    assert.deepEqual(jobNames([title, `${duty} | 2024 – Present`]), []);
    assert.deepEqual(jobNames([title, duty, "2024 – Present"]), []);
  }
  for (const employer of ["Maple Labs, UK", "Maple Labs, USA", "Maple Labs, London, UK"])
    assert.deepEqual(jobNames(["Selected roles", `Developer at ${employer} | 2024 – Present`]), name);
});

test("a province's short name leaves the employer before it", () => {
  for (const [province, employer] of [
    ["PEI, Canada", "Spruce Design"], ["Prince Edward Island", "Spruce Design"], ["PEI", "Spruce Design, PEI"],
    ["P.E.I.", "Spruce Design, P.E.I."], ["P.E.I., Canada", "Spruce Design, P.E.I."],
  ]) {
    for (const rows of [[`Developer at Spruce Design, ${province} | 2022 – Present`], ["Developer", `Spruce Design, ${province}`, "2022 – Present"]])
      assert.deepEqual(jobNames(rows), [`Developer, ${employer}, 2022`], rows.join(" / "));
  }
});

test("an employer written in lower case is still an employer", () => {
  const names = ["lululemon", "Société de transport de Montréal", "Engineers without Borders", "Boeing canada"];
  for (const name of names) {
    assert.deepEqual(jobNames(["Developer", `${name}, Canada`, "2024 – Present"]), [`Developer, ${name}, 2024`]);
    assert.deepEqual(jobNames([name, "Developer | 2024 – Present", "React, TypeScript, Node"]), [`Developer, ${name}, 2024`]);
    assert.deepEqual(jobNames([name, "Developer", "Toronto, Canada", "2024 – Present"]), [`Developer, ${name}, 2024`]);
  }
});

test("an employer written in lower case keeps its job above a city and its country or province", () => {
  const jobs = [["Developer", "Bell canada", "2024 – Present"], ["Intern", "Engineers without Borders", "2022 – 2023"], ["Barista", "lululemon", "2020 – 2021"]];
  const names = jobs.map(([title, employer, date]) => `${title}, ${employer}, ${date.slice(0, 4)}`);
  for (const place of ["Toronto, Canada", "Toronto, Ontario"]) {
    for (const lines of [
      ([title, employer, date]: string[]) => [`${title} | ${date}`, employer, place],
      ([title, employer, date]: string[]) => [`${title}, ${date}`, employer, place],
      ([title, employer, date]: string[]) => [title, date, employer, place],
      ([title, employer, date]: string[]) => [title, employer, date, place],
    ]) for (const count of [2, 3]) {
      const rows = jobs.slice(0, count).flatMap(lines);
      assert.deepEqual(jobNames(rows), names.slice(0, count), rows.join(" / "));
    }
  }
  // Cashier is not a title the reader knows, so only the name above it shows that the employer comes first.
  for (const place of ["Toronto, Canada", "Pune, India", "Toronto, Ontario"]) for (const lines of [["Cashier | 2024 – Present"], ["Cashier", "2024 – Present"]]) {
    const cashier = ["Bell canada", ...lines, place];
    assert.deepEqual(jobNames(cashier), ["Cashier, Bell canada, 2024"], cashier.join(" / "));
    assert.deepEqual(jobNames([...cashier, "lululemon", "Developer", "2022 – 2023", place]), ["Cashier, Bell canada, 2024", "Developer, lululemon, 2022"]);
  }
  // A line with both names is a job, not the place of the one above.
  const both = ["Developer", "Cedar", "2024 – Present", "Volunteer Experience", "Quill, Ottawa, Canada | Software Engineer, Payments", "2022 – 2023"];
  assert.deepEqual(jobNames(both), ["Developer, Cedar, 2024", "Software Engineer, Payments, Quill, 2022"]);
  // With the employer first, the line above a title is the employer and the one below a description.
  assert.deepEqual(jobNames(["Quill, Canada", "Developer", "2024 – Present", "Front end work"]), ["Developer, Quill, 2024"]);
});

test("a line under the heading is no employer when the jobs below it show theirs", () => {
  for (const country of ["", ", Canada"]) {
    const rows = written((title, employer, date) => [title, employer + country, date]);
    assert.deepEqual(jobNames(["Selected roles", ...rows]), threeNames, country);
  }
  for (const employer of ["Kite Works, Pune, India", "Kite & Ash, Pune, India", "Northlake University, Canada"])
    assert.deepEqual(jobNames(["Selected roles", "2024 – Present", employer, "Developer"]), [`Developer, ${employer.split(",")[0]}, 2024`]);
  const below = written((title, employer, date) => [title, date, employer, "Toronto, ON"]);
  assert.deepEqual(jobNames(["Selected roles", ...below]), threeNames);
  const oneLine = ["Developer, Kite Works, Canada | 2024 – Present", "Intern, Walnut Press | 2022 – 2023"];
  assert.deepEqual(jobNames(["Selected roles", ...oneLine]), threeNames.slice(0, 2));
});

test("an employer named like a place or a suffix is still read", () => {
  for (const employer of ["UN", "United Way Bay Area", "Habitat for Humanity Greater Toronto Area", "Georgia", "Studio, C"])
    assert.deepEqual(jobNames(["Developer", employer, "2024 – Present"]), [`Developer, ${employer}, 2024`]);
  for (const employer of ["Limited Brands", "Corporation of the City of Waterloo", "Kite Works, Ltd."])
    assert.deepEqual(jobNames([`Developer, ${employer} | 2024 – Present`]), [`Developer, ${employer}, 2024`]);
});

test("a location stays whole when it starts with the employer's name", () => {
  const location = (row: string) => parse([`Experience\n${row} | 2024 – Present`]).workHistory[0].location;
  assert.equal(location("York | Developer | York, ON"), "York, ON");
  assert.equal(location("Kit | Developer | Kitchener, ON"), "Kitchener, ON");
  assert.equal(location("Developer | Kite Works, Toronto, ON"), "Toronto, ON");
  const above = parse(["Experience\nYork\nDeveloper | York, ON | 2024 – Present"]).workHistory[0];
  assert.deepEqual([above.company, above.location], ["York", "York, ON"]);
});

test("a resume of hundreds of jobs is read well inside the time the page allows", () => {
  const rows = Array.from({ length: 400 }, () => ["Developer", "Kite Works, Canada", "2021 – 2022", "Toronto, Canada", "• Wrote docs"]);
  const start = performance.now();
  assert.equal(jobNames(rows.flat()).length, 400);
  assert.ok(performance.now() - start < 10_000);
});

test("a name that is no city stays the employer beside places on other lines", () => {
  for (const employer of ["Kite Works Inc.", "Kite & Walnut", "Northlake University"]) {
    const rows = ["Developer", `${employer}, Canada`, "2024 – Present", "Berlin, Germany"];
    assert.deepEqual(jobNames(rows), [`Developer, ${employer}, 2024`]);
  }
  const rows = ["Developer, Canada", "Kite Works", "2024 – Present", "Berlin, Germany"];
  assert.deepEqual(jobNames(rows), threeNames.slice(0, 1));
  for (const employer of ["EY", "United Nations", "European Union"])
    assert.deepEqual(jobNames(["Developer", employer, "2024 – Present"]), [`Developer, ${employer}, 2024`]);
});

test("a job never reaches past a bullet or a labelled line for its title", () => {
  for (const line of ["- Built billing tools", "Technologies: React, Go"]) {
    const rows = ["Kite Works", "2024 – Present", line, "Intern", "Walnut Press", "2022 – 2023"];
    assert.deepEqual(jobNames(rows), threeNames.slice(1, 2), line);
  }
});

test("a role listed without its employer never takes a place as one", () => {
  assert.deepEqual(jobNames(["Developer", "Toronto, ON", "2024 – Present"]), []);
  const first = ["Developer, Kite Works, 2024"];
  for (const place of ["Toronto, ON", "Toronto, Ontario, Canada", "Berlin, Germany"]) {
    assert.deepEqual(jobNames(["Kite Works", "Developer", "2024 – Present", place, "Intern", "2022 – 2023", place]), first, place);
    assert.deepEqual(jobNames(["Kite Works", "Developer", place, "2024 – Present", "Intern", place, "2022 – 2023"]), first, place);
  }
});

test("a university keeps its name where a place follows it", () => {
  for (const place of ["ON", "Ontario", "Canada", "Waterloo, ON", "Waterloo, Canada"]) {
    const rows = ["Research Assistant", `Northlake University, ${place}`, "2024 – 2025", "Developer", "Kite Works", "2022 – 2023"];
    assert.deepEqual(jobNames(rows), ["Research Assistant, Northlake University, 2024", "Developer, Kite Works, 2022"], place);
  }
  for (const place of ["College Station, TX", "College Station, Texas"])
    assert.deepEqual(jobNames(["Kite Works", place, "Developer", "2024 – Present"]), threeNames.slice(0, 1), place);
});
