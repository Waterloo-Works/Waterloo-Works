import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "../parse.ts";
import { jobNames } from "./markedJobs.ts";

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

test("a promotion or an unreadable employer above a place leaves the next job its employer", () => {
  const lead = ["Team Lead", "Maple Systems", "May 2024", "Present"];
  const later = [["Developer", "Kite Harbour", "2020", "2021"], ["Intern", "Walnut Bay", "2018", "2019"]];
  // Places on the promotion only, on every job, and mixed.
  for (const [place, next] of [
    ["Toronto, ON", ""], ["Toronto, Ontario, Canada", ""], ["Berlin, Germany", ""], ["Canada", "Canada"],
    ["Toronto, ON", "Toronto, ON"], ["Toronto, Ontario, Canada", "Berlin, Germany"], ["Toronto, Ontario, Canada", "Singapore"],
  ]) {
    for (const length of ["", " (1 year 3 months)"]) for (const joint of ["\n", " | "]) {
      const job = (employer: string, title: string, dates: string, at: string) =>
        [employer, ...`${title}${joint}${dates}${length}`.split("\n"), at].filter(Boolean);
      const jobs = (country: string) =>
        [...job(`Kite Harbour${country}`, "Developer", "2020 – 2021", next), ...job("Walnut Bay", "Intern", "2018 – 2019", next)];
      const promotion = [...job("Maple Systems", "Team Lead", "May 2024 – Present", place), ...job("", "Analyst", "2022 – 2023", place)];
      for (const country of ["", ", Canada", ", Pune, India"]) check([...promotion, ...jobs(country)], [lead, ...later]);
      const beside = [...job("Yahoo!", "Team Lead", "2022 – 2023", place), ...jobs("")];
      assert.deepEqual(jobNames(beside).slice(-2), ["Developer, Kite Harbour, 2020", "Intern, Walnut Bay, 2018"], beside.join(" / "));
    }
  }
  const three = [
    "Yahoo!", "Team Lead | May 2024 – Present", "Singapore", "Kite Harbour", "Developer | 2020 – 2021", "Greater Toronto Area",
    "Walnut Bay, Pune, India", "Intern | 2018 – 2019", "San Francisco Bay Area",
  ];
  assert.deepEqual(jobNames(three).slice(-2), ["Developer, Kite Harbour, 2020", "Intern, Walnut Bay, 2018"]);
});

test("a city is never the title beside an employer that cannot be read", () => {
  const yahoo = (place: string) => ["Team Lead", "Yahoo!", "2024 – 2025", place];
  check([...yahoo("Berlin, Germany"), "Intern", "Walnut Bay", "2022 – 2023", "Berlin, Germany"], [["Intern", "Walnut Bay", "2022", "2023"]]);
  check([
    "Developer", "Kite Works", "May 2024 – Present", "Toronto, Ontario, Canada", ...yahoo("Toronto, Ontario, Canada"),
    "Intern", "Walnut Press", "2022 – 2023", "Montreal, Quebec, Canada",
  ], [developer, intern]);
});

test("an employer before a city and country keeps its job beside other lines", () => {
  const manager = ["Product Manager", "Quill", "May 2024", "Present"];
  const barista = ["Barista", "Fern Cafe", "2022", "2023"];
  for (const skills of ["Python, SQL", "React, TypeScript, Node"]) {
    check(["Quill, Bengaluru, India", "Product Manager", "May 2024 – Present", skills], [manager]);
    check(["Product Manager", "Quill, Canada | May 2024 – Present", skills], [manager]);
  }
  check(["Product Manager", "Quill, Pune, India", "May 2024 – Present", "Barista", "Fern Cafe, Toronto, Canada", "2022 – 2023"], [manager, barista]);
  check(["Barista", "Fern Cafe, Pune, India", "2022 – 2023", "Product Manager", "Quill, Toronto, Canada", "May 2024 – Present"], [barista, manager]);
  check(["May 2024 – Present", "Product Manager", "Quill, Pune, India", "2022 – 2023", "Barista", "Fern Cafe, Toronto, Canada"], [manager, barista]);
  check([
    "Quill, Toronto, Canada", "Product Manager", "May 2024 – Present", "Fern Cafe, Bengaluru, India", "Barista", "2022 – 2023",
  ], [manager, barista]);
  check([
    "Barista | 2022 – 2023", "Fern Cafe, Canada", "Developer | May 2024 – Present", "Kite Works", "Toronto, ON", "Analyst | 2020 – 2021", "Toronto, ON",
  ], [barista, developer]);
});

test("an unfamiliar title after a known one keeps its job beside an employer before a city and country", () => {
  const jobs = [["Developer", "Quill", "May 2024", "Present"], ["Line Cook", "Fern Cafe", "2022", "2023"], ["Dog Walker", "Oak Grill", "2020", "2021"]];
  const orders: [string, (title: string, employer: string, dates: string) => string[]][] = [
    ["title, employer, dates", (title, employer, dates) => [title, employer, dates]],
    ["title, employer | dates", (title, employer, dates) => [title, `${employer} | ${dates}`]],
    ["title, dates, employer", (title, employer, dates) => [title, dates, employer]],
    ["dates, title, employer", (title, employer, dates) => [dates, title, employer]],
    ["employer, title, dates", (title, employer, dates) => [employer, title, dates]],
  ];
  const lists = ["Python, SQL", "Python, Docker", "Docker, Python", "Team Lead, Mentor", "• Docker, Python"];
  for (const [order, write] of orders) for (const country of [", Pune, India", ", Canada"]) {
    for (const line of ["", "Worked with the lead designer", ...lists]) {
      const rows = jobs.flatMap(([title, employer, start, end]) => [...write(title, employer + country, `${start} – ${end}`), line]).filter(Boolean);
      check(rows, jobs);
      if (!order.startsWith("dates") && lists.includes(line)) check(rows.slice(-4), jobs.slice(-1));
    }
  }
});

test("a title and employer on one line are not replaced by the lists around them", () => {
  const jobs = [["Line Cook", "Fern Cafe", "2022", "2023"], ["Dog Walker", "Oak Grill", "2020", "2021"]];
  for (const lines of [["Python", "SQL"], ["Berlin, Germany", "Python"], ["Python, SQL"]]) {
    check(jobs.flatMap(([title, employer, start, end]) => [`${title}, ${employer}`, `${start} – ${end}`, ...lines]), jobs);
  }
  // A label above the jobs can look like a title and employer too.
  check(["Summary, Highlights", "May 2024 – Present", "Developer, Kite Works", "2022 – 2023", "Intern, Walnut Press"], [developer, intern]);
});

test("a title beside an employer before a country can come first or last on its line", () => {
  const jobs = [["Tester", "Kite Harbour", "May 2024", "Present"], ["Data Analyst", "Walnut Bay", "2022", "2023"], ["Cashier", "Oak Grill", "2020", "2021"]];
  for (const write of [
    (title: string, employer: string) => `${title} | ${employer}, Canada`, (title: string, employer: string) => `${employer}, Canada | ${title}`,
  ]) for (const under of [[], ["• Helped customers every day"]]) {
    for (const some of [jobs, jobs.slice(0, 2), [jobs[0], jobs[2]], jobs.slice(1)]) {
      check(some.flatMap(([title, employer, start, end]) => [write(title, employer), `${start} – ${end}`, ...under]), some);
    }
  }
  check(["Kite Harbour, Canada | Stock Clerk", "May 2024 – Present"], [["Stock Clerk", "Kite Harbour", "May 2024", "Present"]]);
  // The first line shows the order for the second, which neither name settles.
  check(["Kite Harbour, Canada | Tester", "May 2024 – Present", "Oak Grill | Cashier", "2020 – 2021"], [jobs[0], jobs[2]]);
});

test("a place after an unreadable employer does not become the next job's employer", () => {
  const later = [["Cashier", "Oak & Ash", "2022", "2023"], ["Lab Technician", "Quill", "2020", "2021"]];
  check([
    "Research Assistant", "Yahoo!", "May 2024 – Present", "Singapore", "Cashier", "Oak & Ash", "2022 – 2023", "Greater Toronto Area",
    "Lab Technician", "Quill", "2020 – 2021", "Toronto, ON, Canada",
  ], later);
  check(["Quill, Germany", "Cashier | May 2024 – Present", "Berlin, Germany"], [["Cashier", "Quill", "May 2024", "Present"]]);
});

const longBullet = "• Moved every billing report to a new database for the finance team";

test("the end of a wrapped description does not replace an employer before a country", () => {
  const jobs = [["Developer", "Quill", "May 2024", "Present"], ["Line Cook", "Walnut Bay", "2022", "2023"], ["Analyst", "Fern Harvest", "2020", "2021"]];
  const ends = [
    ["• Presented the results at a national conference in", "Berlin, Germany"],
    ["• Helped the team move its systems to a new", "office in Toronto, Canada"],
    ["• Served up to 200 customers a day and kept the counter ready for the next", "shift"],
    ["Maintained lab equipment, prepared samples", "and recorded results for two", "studies."],
    ["Wrote unit and integration tests in TypeScript,", "React Testing Library and Playwright"],
    ["- Analyzed survey data from students", "across Canada, Mexico and the", "States"],
    ["- Analyzed survey data from students across the United", "States"],
    ["• Wrote unit and integration tests in React Testing", "Library and Playwright."],
    ["• Presented the results in Berlin, Germany"],
  ];
  for (const write of [
    (title: string, employer: string, dates: string) => [title, employer, dates],
    (title: string, employer: string, dates: string) => [employer, title, dates],
    (title: string, employer: string, dates: string) => [title, `${employer} | ${dates}`],
    (title: string, employer: string, dates: string) => [`${title} | ${employer} | ${dates}`],
    (title: string, employer: string, dates: string) => [title, dates, employer],
  ]) for (const country of [", Canada", ", Toronto, Canada"]) for (const end of ends) {
    for (const only of [false, true]) {
      check(jobs.flatMap(([title, employer, start, finish], i) =>
        [...write(title, employer + country, `${start} – ${finish}`), ...(only && i ? [] : end)]), jobs);
    }
  }
  check(["May 2024 – Present", "Cashier", "Maple Labs, Toronto, Canada", "• Presented the results in Berlin, Germany",
    "2022 – 2023", "Analyst", "Oak Grill, Toronto, Canada"], [["Cashier", "Maple Labs", "May 2024", "Present"], ["Analyst", "Oak Grill", "2022", "2023"]]);
});

test("a job right under a long description is still read", () => {
  for (const [title, employer] of [["Educator", "lululemon"], ["barista", "fern cafe"], ["Line Cook", "Oak Grill Intl."], ["Analyst", "Walnut Bay"]]) {
    for (const line of [longBullet, "• Kept the store open and helped customers check in", "• Ran the register, the counter and the stockroom,"]) {
      check(["Developer", "Kite Works", "May 2024 – Present", line, title, employer, "2022 – 2023"], [developer, [title, employer, "2022", "2023"]]);
    }
  }
  const cook = (title: string, employer: string) => [[title, employer, "2022", "2023"]];
  check([longBullet, "Line Cook, Quill Inc.", "2022 – 2023", "Python, SQL"], cook("Line Cook", "Quill Inc."));
  check([longBullet, "maple labs", "Line Cook | Toronto, Canada | 2022 – 2023"], cook("Line Cook", "maple labs"));
  check(["• Ran the register, the counter and the stockroom,", "● Intern", "Walnut Press", "2022 – 2023", "Python, SQL"], [intern]);
  // “cook” is too short to be a wrapped line.
  for (const list of [["Python, SQL"], ["Python", "SQL"]]) check(["cook", "quill", "2022 – 2023", ...list], cook("cook", "quill"));
});

test("a list of two skills under the dates does not replace a job", () => {
  const under = (title: string, employer: string, list: string) =>
    check([title, employer, "May 2024 – Present", list], [[title, employer.replace(/, Brazil$/, ""), "May 2024", "Present"]]);
  under("Line Cook", "Oak Grill", "Photoshop, Illustrator");
  under("Research Assistant", "University of Waterloo, Faculty of Mathematics, Waterloo", "Python, SQL");
  under("Line Cook", "Banco do Brasil, Brazil", "Python, SQL");
  check(["May 2024 – Present", "Intern", "Cedar", "React, Docker", "May 2023 – April 2024", "Developer", "Walnut Bay", "Python, Jupyter"],
    [["Intern", "Cedar", "May 2024", "Present"], ["Developer", "Walnut Bay", "May 2023", "April 2024"]]);
  const city = "City of Waterloo, Recreation, Waterloo", quill = "Quill, Waterloo, Ont.";
  check(["May 2024 – Present", "Intern", quill, "React, Docker", "May 2023 – April 2024", "Research Assistant", city, "Python, SQL"],
    [["Intern", quill, "May 2024", "Present"], ["Research Assistant", city, "May 2023", "April 2024"]]);
  check([longBullet, "cook", "quill", "2022 – 2023", "Python, SQL"], [["cook", "quill", "2022", "2023"]]);
});

test("a state code at the end of an employer line is not an unfinished sentence", () => {
  for (const [employer, state] of [["Cedar Ridge Academy", "Portland, OR"], ["Purdue University", "Indianapolis, IN"]]) {
    for (const list of [["React, Docker"], ["Photoshop", "Illustrator"]]) {
      check([`${employer}, ${state}`, "Intern", "May 2024 – Present", ...list], [["Intern", employer, "May 2024", "Present"]]);
    }
  }
});
