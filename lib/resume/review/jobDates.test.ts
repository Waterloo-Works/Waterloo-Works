import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "./parse.ts";

const developer = ["Software Developer", "Kite Works", "Sep 2022", "May 2024"];
const analyst = ["Data Analyst", "Plum Studio", "Jan 2021", "Aug 2022"];
const designer = ["Designer", "Fern Labs", "Jun 2024", "Present"];
const header = "Software Developer | Kite Works | Sep 2022";
const previous = "Data Analyst | Plum Studio | Jan 2021 – Aug 2022";
const read = (...rows: string[]) => parse([["Experience", ...rows].join("\n")]);
const jobs = (review: ReturnType<typeof parse>) =>
  review.workHistory.map(({ position, company, startDate, endDate }) => [position, company, startDate, endDate]);

test("a job keeps both dates and source lines when the dash falls on either side of a line break", () => {
  for (const [start, end] of [[`${header} –`, "May 2024"], [header, "– May 2024"]]) {
    const review = read(start, end, "• Shipped the release", previous);
    assert.deepEqual(jobs(review), [developer, analyst]);
    const [first, second] = review.workHistory;
    assert.deepEqual(first.evidence.map((id) => review.lines[id].text), [start, end]);
    assert.deepEqual(first.highlights, [{ text: "Shipped the release", evidence: [3] }]);
    assert.deepEqual(second.evidence, [4]);
  }
});

test("a wrapped range beside either the title or employer keeps the other line", () => {
  for (const rows of [
    ["Developer | 09/2022 to", "Current", "Kite Works"],
    ["Kite Works | 09/2022", "— Current", "Developer"],
    ["Developer", "Kite Works | 09/2022-", "Current"],
    ["Kite Works", "Developer | 09/2022", "- Current"],
  ]) {
    const review = read(...rows);
    assert.deepEqual(jobs(review), [["Developer", "Kite Works", "09/2022", "Current"]]);
    assert.deepEqual(review.evidence.currentRole, [1, 2, 3]);
  }
});

test("wrapped dates above, between and below adjacent jobs keep their original line numbers", () => {
  for (const order of [[0, 1, 2], [0, 2, 1], [2, 0, 1], [1, 0, 2], [1, 2, 0], [2, 1, 0]]) {
    const rows = [designer, developer, analyst].flatMap(([title, company, start, end], i) => {
      const range = i === 1 ? [start, `– ${end}`] : [`${start} –`, end];
      return order.flatMap((n) => [[title], [company], range][n]);
    });
    const review = read(...rows);
    assert.deepEqual(jobs(review), [designer, developer, analyst], rows.join(" / "));
    assert.equal(review.fields.currentRole, "Designer");
    assert.deepEqual(review.evidence.currentRole, [1, 2, 3, 4]);
    assert.deepEqual(review.workHistory.map((job) => job.evidence), [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]);
  }
});

test("an unfinished job cannot take the next job's dates, even when those wrap too", () => {
  const starts = [`${header} –`, header, "Developer at Kite Works Sep 2022", "Software Developer at Kite Works\nSep 2022 –"];
  for (const start of starts) {
    for (const dates of ["Jun 2024 – Present", "- Jun 2024 – Present", "Jun 2024 –\nPresent", "Jun 2024\n– Present"]) {
      const review = read(start, dates, "Designer at Fern Labs");
      assert.deepEqual(jobs(review), [designer], `${start} / ${dates}`);
      assert.equal(review.fields.currentRole, "Designer");
    }
  }
});

test("a year-led bullet cannot supply a job's missing end date", () => {
  const bullets = ["- 2024 award", "- 2024 – 2025 award", "– 2024 | Sales record", "• 2024", "▪ 2024 award", "- 2021", "– Aug 2022"];
  for (const bullet of bullets) {
    for (const start of [header, `${header} –`]) {
      const review = read(start, bullet, previous, "- 2022 team award");
      assert.deepEqual(jobs(review), [analyst], `${start} / ${bullet}`);
      assert.deepEqual(review.workHistory[0].highlights, [{ text: "2022 team award", evidence: [4] }]);
    }
  }
});

test("an inline skills list stops at a job with a wrapped date", () => {
  const review = read(
    "Designer at Fern Labs | Jun 2024 – Present",
    "Skills: React",
    "Java Developer | Kite Works | Sep 2022 –",
    "May 2024",
  );
  assert.deepEqual(jobs(review), [designer, ["Java Developer", ...developer.slice(1)]]);
  assert.deepEqual(review.fields.skills, ["React"]);
  assert.deepEqual(review.workHistory[1].evidence, [3, 4]);
});

test("a date cannot cross an intervening section or label", () => {
  for (const divider of ["Awards: App of the year", "Skills: React", "Education\nExperience"]) {
    assert.deepEqual(jobs(read(`${header} –`, divider, "May 2024", previous)), [analyst]);
  }
});

test("a year in the employer name does not block the job's own dates", () => {
  assert.deepEqual(jobs(read("Developer at Studio 2024", "2022 – 2023")), [["Developer", "Studio 2024", "2022", "2023"]]);
});

test("a wrapped range with a work location keeps its own start after an unfinished job", () => {
  for (const place of ["Remote", "Hybrid", "On-site", "Toronto, ON"]) {
    for (const range of [["Jun 2024", `– Present | ${place}`], ["Jun 2024 –", `Present | ${place}`]]) {
      const review = read(`${header} –`, ...range, "Designer at Fern Labs");
      assert.deepEqual(jobs(review), [designer]);
      assert.equal(review.fields.currentRole, "Designer");
      assert.deepEqual(review.evidence.currentRole, [2, 3, 4]);
    }
  }
  assert.deepEqual(jobs(read(header, "- 2024 | Award in Seattle, WA")), []);
});

test("a marked achievement after an unfinished job cannot date the next title", () => {
  const range = "Jun 2024 – Present";
  for (const mark of ["-", "–", "—", "•", "*", "▪", "●"]) {
    for (const next of [
      ["Designer at Fern Labs", range], ["Designer", "Fern Labs", range], ["Fern Labs", "Designer", range],
      ["Designer", range, "Fern Labs"], ["Designer", `Fern Labs | ${range}`],
    ]) {
      const review = read(`${header} –`, `${mark} 2024 – 2025 award`, ...next);
      assert.deepEqual(jobs(review), [designer], `${mark} / ${next}`);
      assert.equal(review.fields.currentRole, "Designer");
    }
  }
  for (const suffix of ["", " | Remote", ", 20 hours per week"]) {
    const review = read(`${header} –`, `- 2024 – Present${suffix}`, "Designer at Fern Labs");
    assert.deepEqual(jobs(review), [["Designer", "Fern Labs", "2024", "Present"]]);
  }
});

test("a work qualifier after a wrapped date stays with its own job, not the employer name", () => {
  for (const suffix of [" (contract)", " (Part-time)", " | Full time", ", 20 hours per week"]) {
    const review = read(`${header} –`, `May 2024${suffix}`);
    assert.deepEqual(jobs(review), [developer]);
    assert.deepEqual(review.workHistory[0].evidence, [1, 2]);
    for (const names of [["Designer at Fern Labs"], ["Designer", "Fern Labs"]]) {
      const next = read(`${header} –`, "Jun 2024", `– Present${suffix}`, ...names);
      assert.deepEqual(jobs(next), [designer]);
      assert.equal(next.fields.currentRole, "Designer");
    }
  }
  for (const prose of ["(contract award)", "(contract) won", "20 hours per week volunteering"]) {
    assert.deepEqual(jobs(read(header, `- 2024 ${prose}`)), []);
  }
});

test("weekly hours on consecutive marked ranges do not turn the first date into an award", () => {
  for (const hours of [", 20 hours per week", " (20 hrs/wk)", " | 20 hours/week"]) {
    const review = read(
      `${header} –`, `- 2024 – Present${hours}`, "Designer", "Fern Labs", `- 2022 – 2023${hours}`, "Analyst", "Plum Studio",
    );
    assert.deepEqual(jobs(review), [["Designer", "Fern Labs", "2024", "Present"], ["Analyst", "Plum Studio", "2022", "2023"]]);
    assert.deepEqual(review.evidence.currentRole, [2, 3, 4]);
  }
});

test("a final Co-op column can supply a missing title without replacing an explicit one", () => {
  for (const gap of [" ", "\n"]) {
    const row = `Kite Works | Sep 2022 –${gap}Present | Co-op`;
    const review = read(row);
    assert.deepEqual(jobs(review), [["Co-op", "Kite Works", "Sep 2022", "Present"]]);
    assert.equal(review.fields.currentRole, "Co-op");
    assert.deepEqual(jobs(read(`Developer | ${row}`)), [["Developer", "Kite Works", "Sep 2022", "Present"]]);
  }
});

test("a Co-op qualifier yields to a separate job title and cites the full header", () => {
  const title = "Software Developer";
  for (const suffix of [" (Co-op)", " | Co-op"]) {
    const end = `Present${suffix}`;
    const start = "Kite Works | Sep 2022 –";
    for (const rows of [
      [title, start, end], [start, end, title],
      [title, "Kite Works", "Sep 2022 –", end], ["Sep 2022 –", end, "Kite Works", title],
    ]) {
      const review = read(...rows, "Data Analyst at Plum Studio", "Jan 2021 – Aug 2022");
      assert.deepEqual(jobs(review), [[title, "Kite Works", "Sep 2022", "Present"], analyst], rows.join(" / "));
      assert.equal(review.fields.currentRole, title);
      assert.deepEqual(review.evidence.currentRole.map((id) => review.lines[id].text), rows);
    }
  }
  const adjacent = read("Kite Works | Sep 2022 –", "Present | Co-op", "Data Analyst", "Plum Studio | Jan 2021 – Aug 2022");
  assert.deepEqual(jobs(adjacent), [["Co-op", "Kite Works", "Sep 2022", "Present"], analyst]);
  assert.deepEqual(adjacent.evidence.currentRole, [1, 2]);
});

test("a highlight that names a role cannot replace the next Co-op header", () => {
  const first = "Developer at Walnut Press | Jun 2024 – Present";
  const current = ["Developer", "Walnut Press", "Jun 2024", "Present"];
  for (const dates of [["Sep 2022 – May 2024"], ["Sep 2022 –", "May 2024"], ["Sep 2022", "– May 2024"]]) {
    const next = `Kite Works | ${dates.join("\n")} | Co-op`;
    for (const [mark, start, end] of [
      ["•", "Coordinated the rollout with the", "lead designer at Bay Studio"],
      ["-", "Coordinated the rollout with", "Lead Designer at Bay Studio"],
      ["▪", "Worked with a", "lead designer"],
      ["▪", "Worked with", "a lead designer"],
      ["●", "Worked with", "an analyst"],
      ["*", "Worked with", "the designer"],
    ]) {
      const review = read(first, `${mark} ${start}`, end, next);
      assert.deepEqual(jobs(review), [current, ["Co-op", ...developer.slice(1)]]);
      assert.deepEqual(review.workHistory[0].highlights, [{ text: `${start} ${end}`, evidence: [2, 3] }]);
      assert.deepEqual(review.workHistory[1].evidence, dates.length === 1 ? [4] : [4, 5]);
    }
    const marked = read(first, "● Worked with the lead designer", next);
    assert.deepEqual(jobs(marked), [current, ["Co-op", ...developer.slice(1)]]);
    const separate = read(first, "• Worked with the lead designer", "Software Developer", next);
    assert.deepEqual(jobs(separate), [current, developer]);
  }
});

test("a work mode without a separator preserves both wrapped and repeated marked dates", () => {
  for (const mode of ["Remote", "hybrid", "on site", "On-site", "onsite"]) {
    const next = read(`${header} –`, "Jun 2024", `– Present ${mode}`, "Designer at Fern Labs");
    assert.deepEqual(jobs(next), [designer]);
    assert.deepEqual(next.evidence.currentRole, [2, 3, 4]);
    const marked = read(
      `${header} –`, `- 2024 – Present ${mode}`, "Designer", "Fern Labs", `- 2022 – 2023 ${mode}`, "Analyst", "Plum Studio",
    );
    assert.deepEqual(jobs(marked), [["Designer", "Fern Labs", "2024", "Present"], ["Analyst", "Plum Studio", "2022", "2023"]]);
    assert.equal(marked.fields.currentRole, "Designer");
    assert.deepEqual(jobs(read(header, `- 2024 ${mode} award`)), []);
  }
});
