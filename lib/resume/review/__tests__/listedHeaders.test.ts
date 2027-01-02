import assert from "node:assert/strict";
import { test } from "node:test";
import { proposals, selectedChanges } from "../choices.ts";
import { parse } from "../parse.ts";
import { marks } from "./markedJobs.ts";

const blank = {
  currentRole: "", skills: [], location: "", school: "", degree: "", graduationYear: null,
  linkedinUrl: "", githubUrl: "", personalWebsite: "", experienceSummary: "",
};
const earlier = "Analyst at Birch Works | 2020 – 2021";
const analyst = ["Analyst", "Birch Works", "2020", "2021"];

function check(rows: string[], jobs: string[][]) {
  const review = parse([["Experience", ...rows].join("\n")]);
  const read = review.workHistory.map((j) => [j.position, j.company, j.startDate, j.endDate]);
  const role = jobs.find((job) => job[3] === "Present")?.[0];
  assert.deepEqual(read, jobs, rows.join(" / "));
  assert.equal(review.fields.currentRole, role);
  assert.deepEqual(selectedChanges(proposals(review, blank), [], blank), role ? { currentRole: role } : {});
  return review.workHistory;
}

test("hours at the start of a listed employer do not make it a work schedule", () => {
  for (const mark of marks) {
    for (const company of ["24 Hour Fitness", "48 Hours Studio", "24 Hr Plumbing", "Contract, Inc."]) {
      const expected = [["Developer", company, "2022", "Present"]];
      check([`${mark} ${company}`, "Developer | 2022 – Present"], expected);
      check(["Developer", `${mark} ${company} | 2022 – Present`], expected);
    }
  }
});

test("an explicit occupation or a lone employer can open like a verb", () => {
  for (const mark of marks) {
    for (const title of ["Assisted living coordinator", "Supported housing specialist", "Managed services engineer"]) {
      const expected = [[title, "Pine Labs", "2022", "Present"]];
      check([`${mark} 2022 – Present | ${title} | Pine Labs`], expected);
      check([`${mark} ${title} | Pine Labs | 2022 – Present`], expected);
    }
    check(["Developer", `${mark} Spoke | 2022 – Present`], [["Developer", "Spoke", "2022", "Present"]]);
    check([`${mark} 2022 – Present | Hired | Developer`], [["Developer", "Hired", "2022", "Present"]]);
    check([`${mark} 2022 – Present | Managed care nurse | Pine Labs`], [["Managed care nurse", "Pine Labs", "2022", "Present"]]);
    for (const text of ["Built tools for the director", "Spoke to the lead engineer", "Interviewed every intern"]) {
      check([earlier, `${mark} 2022 – Present | ${text} | Pine Labs`], [analyst]);
      check([earlier, `${mark} 1. ${text} | Pine Labs | 2022 – Present`], [analyst]);
    }
  }
});

test("numbered results and staff descriptions do not become a preselected role", () => {
  for (const mark of marks) {
    for (const result of ["Increased revenue as manager", "Trained Team", "Onboarded new staff", "Organised meetings"]) {
      for (const prefix of ["", "1. ", "2) "]) {
        const text = `${prefix}${result} at Fern Labs | 2022 – Present`;
        const [job] = check([earlier, `${mark} ${text}`], [analyst]);
        assert.deepEqual(job.highlights, [{ text, evidence: [2] }]);
      }
    }
  }
});

test("a role word inside an employer cannot turn a highlight into the next employer", () => {
  for (const mark of marks) {
    for (const company of ["Lead Bank", "Designer Brands", "Founder Capital"]) {
      const [job] = check([`${mark} Developer`, `${mark} ${company} | 2022 – Present`, `${mark} TypeScript`], [
        ["Developer", company, "2022", "Present"],
      ]);
      assert.deepEqual(job.evidence, [1, 2]);
      assert.deepEqual(job.highlights, [{ text: "TypeScript", evidence: [3] }]);
    }
  }
});

test("a listed work detail leaves the header and date together in either order", () => {
  for (const mark of marks) {
    const pair = `${mark} Developer at Kite Works`;
    for (const detail of ["Full-time", "Contract from home", "Part time while in school", "Permanent, full time", "20 hrs/week", "40 hours per week"]) {
      check([pair, `${mark} ${detail}, 2024 – Present`], [["Developer", "Kite Works", "2024", "Present"]]);
      for (const date of ["2024 – Present | Downtown campus", `${mark} 2024 – Present | Downtown campus`]) {
        for (const rows of [[pair, `${mark} ${detail}`, date], [date, `${mark} ${detail}`, pair]]) {
          const [job] = check(rows, [["Developer", "Kite Works", "2024", "Present"]]);
          assert.deepEqual(job.evidence, [1, 3]);
        }
      }
    }
  }
});

test("an employer resembling an award keeps its dates and the better supported title", () => {
  for (const mark of marks) {
    for (const company of ["Best Buy", "Top Gear", "Outstanding Foods"]) {
      for (const end of ["Present", "2023"]) {
        const employer = `${mark} ${company} | 2022 – ${end}`;
        const developer = ["Developer", company, "2022", end];
        check([employer, "Developer", `${mark} Hackathon Winner | 2018 – 2019`], [developer]);
        check([earlier, `${mark} Shift lead`, employer, "Developer"], [analyst, developer]);
      }
    }
  }
});

const kite = ["Developer", "Kite Works", "2024", "Present"];
const numbers = ["", "1. ", "(2) "];

function checkDescription(line: string, mark: string) {
  check([`${mark} Kite Works`, "Developer", "2024 – Present", line], [kite]);
  check([`${mark} Developer`, `${mark} Kite Works`, `${mark} 2024 – Present`, line], [kite]);
  check([line, "2024 – Present", "Developer at Kite Works"], [kite]);
  check([earlier, `${line} | 2022 – Present`], [analyst]);
}

test("a listed sentence that opens with a verb and ends in an occupation stays a description", () => {
  const verbs = [
    "Hired junior designer", "Managed senior engineer", "Worked under senior analyst", "Managed intake coordinator and analyst",
    "Interviewed summer intern",
  ];
  for (const mark of marks) {
    for (const number of numbers) {
      for (const verb of verbs) for (const rest of [", brand refresh", " | Fern Labs"]) checkDescription(`${mark} ${number}${verb}${rest}`, mark);
    }
    check(["Developer at Kite Works | 2024 – Present", `${mark} Coached | 2018 – 2019`, `${mark} Intern`, "Walnut Press | 2022 – 2023"], [
      kite, ["Intern", "Walnut Press", "2022", "2023"],
    ]);
  }
});

test("a verb before a dash or dot keeps the names after it out of the jobs", () => {
  const lines = ["Ran weekly demos – engineers at Fern Labs", "Worked on billing · lead designer at Fern Labs", "Taught coding – new staff at Fern Labs"];
  for (const mark of marks) {
    for (const line of lines) {
      for (const number of numbers) checkDescription(`${mark} ${number}${line}`, mark);
      check([earlier, `${mark} 2022 – Present | ${line}`], [analyst]);
    }
  }
});

test("a work detail with more words after it never becomes the title or the employer", () => {
  const details = [
    "Contract, 6 months", "Contract, maternity cover", "Full-time, salaried", "Full-time, Downtown campus", "Part-time, 20 hours weekly",
    "Full-time (evenings)", "20 hours weekly", "20 hours a week", "20 Hours Per Week", "20 HOURS WEEKLY", "37.5 hours per week",
  ];
  for (const mark of marks) {
    for (const detail of details) {
      for (const pair of [["Developer at Kite Works"], [`${mark} Developer at Kite Works`], [`${mark} Developer | Kite Works`]]) {
        for (const dated of [`${detail}, 2024 – Present`, `${detail} | 2024 – Present`]) {
          check([...pair, `${mark} ${dated}`], [kite]);
          check([`${mark} ${dated}`, ...pair], [kite]);
        }
        check([...pair, `${mark} ${detail}`, `${mark} 2024 – Present`], [kite]);
      }
      check(["Developer", "Kite Works", `${mark} ${detail} | 2024 – Present`], [kite]);
      check([`${mark} Developer | ${detail} | Kite Works | 2024 – Present`], [kite]);
    }
  }
});

test("an employer whose name ends in Co-op keeps the title above it", () => {
  for (const mark of marks) {
    const title = `${mark} Analyst`;
    for (const company of ["Calgary Co-op", "Mountain Equipment Co-op"]) {
      for (const job of [[title, `${mark} ${company} | 2022 – 2023`], [title, `${mark} ${company}`, `${mark} 2022 – 2023`]]) {
        const [read] = check([...job, `${mark} TypeScript`], [["Analyst", company, "2022", "2023"]]);
        assert.deepEqual(read.highlights, [{ text: "TypeScript", evidence: [job.length + 1] }]);
      }
    }
  }
});

test("a finished job at an employer resembling an award keeps an unfamiliar title", () => {
  const open = "Developer at Kite Works | 2024 – Present";
  for (const mark of marks) {
    for (const company of ["Best Buy", "Top Hat", "Outstanding Foods"]) {
      const job = [`${mark} Shift supervisor`, `${mark} ${company} | 2021 – 2023`];
      const supervisor = ["Shift supervisor", company, "2021", "2023"];
      check(job, [supervisor]);
      check([open, ...job, `${mark} Opened the store`], [kite, supervisor]);
      check([open, `${mark} Opened the store`, job[1]], [kite]);
    }
    check([open, `${mark} Shift supervisor`, `${mark} Hackathon Winner | 2021 – 2023`], [kite]);
  }
});

test("an employer resembling an award keeps its own job directly beside another", () => {
  const near = ["Shift supervisor", "Tim Hortons"], store = ["Sales Associate", "Best Buy"];
  const layouts: ((title: string, employer: string, date: string) => string[])[] = [
    (t, e, d) => [t, `${e} | ${d}`], (t, e, d) => [`${e} | ${d}`, t], (t, e, d) => [`${d} | ${e}`, t],
  ];
  for (const mark of marks) {
    for (const company of ["Best Buy", "Top Hat", "Outstanding Foods", "Best Western"]) {
      for (const pair of [[near, [store[0], company]], [[store[0], company], near]]) {
        for (const layout of layouts) for (const marked of [[0, 1], [0], [1]]) {
          const jobs = pair.map(([title, employer], i) => [title, employer, ["2021", "2018"][i], ["2023", "2020"][i]]);
          const rows = jobs.flatMap(([title, employer, start, end]) =>
            layout(title, employer, `${start} – ${end}`).map((row, k) => (marked.includes(k) ? `${mark} ${row}` : row)));
          check(rows, jobs);
        }
      }
    }
    for (const [own, title] of [["", "Line cook"], [`${mark} `, "Sales Associate"]]) {
      check([`${own}Shift supervisor`, `${own}Tim Hortons | 2024 – Present`, `${own}${title}`, `${mark} Best Buy | 2021 – 2023`], [
        [...near, "2024", "Present"], [title, "Best Buy", "2021", "2023"],
      ]);
    }
    check([`${mark} Best Buy | 2021 – 2023`, "Sales Associate", "Kite Works | 2018 – 2020", "Developer"], [
      [...store, "2021", "2023"], ["Developer", "Kite Works", "2018", "2020"],
    ]);
    check([`${mark} Best Buy | 2018 – 2020`, `${mark} Team member`, "Kite Works", "2015 – 2016", "Developer"], [
      ["Team member", "Best Buy", "2018", "2020"], ["Developer", "Kite Works", "2015", "2016"],
    ]);
    // With a place, a job can be whole on four lines.
    check(["Developer", "Kite Works", "2021 – 2023", "Berlin, Germany", `${mark} Top Hat | 2018 – 2020`, "Walnut Press", "Cashier", "Berlin, Germany", "2015 – 2016"], [
      ["Developer", "Kite Works", "2021", "2023"], ["Cashier", "Walnut Press", "2015", "2016"],
    ]);
  }
});

test("an award takes no line from a whole job beside it", () => {
  const intern = ["Intern", "Walnut Press", "2022", "2023"];
  for (const mark of marks) {
    for (const award of ["Best Booth", "Top Seller", "Outstanding Volunteer"]) {
      const line = `${mark} ${award} | 2018 – 2019`;
      for (const first of ["Intern", `${mark} Intern`]) {
        check(["Developer at Kite Works | 2024 – Present", line, first, "Walnut Press | 2022 – 2023", `${mark} Customer support`], [kite, intern]);
        check([first, "Walnut Press", "2022 – 2023", line, first.replace("Intern", "Developer"), "Kite Works", "2024 – Present"], [intern, kite]);
      }
      check([line, `${mark} Developer`, `${mark} Kite Works | 2024 – Present`], [kite]);
      check([line, "Kite Works", "Developer", `${mark} 2024 – Present`, "Walnut Press", "Intern", `${mark} 2022 – 2023`, "Customer support"], [kite, intern]);
    }
  }
});

test("a job with any one line marked keeps its names above a line resembling an award", () => {
  const date = "2024 – Present";
  const layouts: ((title: string, employer: string) => string[])[] = [
    (t, e) => [date, t, e], (t, e) => [date, e, t], (t, e) => [t, date, e], (t, e) => [e, date, t], (t, e) => [`${e} | ${date}`, t],
  ];
  for (const mark of marks) {
    for (const award of ["Best Booth | 2018 – 2019", "Outstanding Volunteer, 2017 – 2018"]) {
      for (const layout of layouts) for (const line of layout("", "").keys()) {
        const rows = layout("Cashier", "Tim Hortons").map((row, i) => (i === line ? `${mark} ${row}` : row));
        const job = ["Cashier", "Tim Hortons", "2024", "Present"];
        check([...rows, `${mark} ${award}`], [job]);
        check([...rows, `${mark} ${award}`, earlier], [job, analyst]);
      }
    }
    const first = [`${mark} ${date}`, "Line cook", "Tim Hortons"], next = [`${mark} 2022 – 2023`, "Lifeguard", "City of Guelph"];
    const review = parse([["Experience", ...first, `${mark} Best Booth | 2018 – 2019`, `${mark} Customer support`, ...next].join("\n")]);
    const read = review.workHistory.map((j) => `${j.position} at ${j.company} ${j.startDate}`);
    assert.ok(read.includes("Line cook at Tim Hortons 2024"), read.join("; "));
    assert.ok(read.includes("Lifeguard at City of Guelph 2022"), read.join("; "));
    assert.equal(review.fields.currentRole, "Line cook");
    check(["Line cook", `${mark} ${date}`, "Tim Hortons", "Sales Associate", `${mark} Best Buy | 2021 – 2023`], [
      ["Line cook", "Tim Hortons", "2024", "Present"], ["Sales Associate", "Best Buy", "2021", "2023"],
    ]);
  }
});
