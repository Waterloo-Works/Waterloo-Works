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
