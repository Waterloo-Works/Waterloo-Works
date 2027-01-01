import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "../parse.ts";
import { jobNames, marks, orders, threeJobs, threeNames } from "./markedJobs.ts";

test("a description marked ● or ▪ never changes the job above or below it, or becomes one", () => {
  const descriptions = [
    ["Ran the 2018 – 2019 migration"],
    ["Moved records to the new store, 2018 – 2019", "Cut costs by a third"],
    ["Worked with the lead designer at Oak Street Bank, 2018 – 2019"],
    ["Mentored an intern"],
    ["Platform team"],
  ];
  const layouts = [
    ([title, employer, date]: string[]) => [`${title} at ${employer} | ${date}`],
    ([title, employer, date]: string[]) => [`${title} at ${employer}`, date],
    ([title, employer, date]: string[]) => [date, `${title} at ${employer}`],
    ...orders.map((order) => (job: string[]) => order.map((i) => job[i])),
  ];
  for (const mark of marks) {
    for (const description of descriptions) {
      for (const layout of layouts) {
        const rows = threeJobs.flatMap((job) => [...layout(job), ...description.map((line) => `${mark} ${line}`)]);
        assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
      }
    }
  }
});

test("a job marked ● or ▪ on its first line is read without the mark, whatever describes it", () => {
  const layouts = [
    ([title, employer, date]: string[], mark: string) => [`${mark} ${title} at ${employer} | ${date}`],
    ([title, employer, date]: string[], mark: string) => [`${mark} | ${title} at ${employer} | ${date}`],
    ([title, employer, date]: string[], mark: string) => [`${mark} ${title} at ${employer}`, date],
    ...orders.map((order) => (job: string[], mark: string) => order.map((i, at) => (at ? job[i] : `${mark} ${job[i]}`))),
  ];
  const descriptions = [
    "● Ran the 2018 – 2019 migration",
    "▪ Built billing tools",
    "• Mentored an intern",
    "Built billing tools for shops",
  ];
  for (const mark of marks) {
    for (const description of [[], ...descriptions.map((line) => [line])]) {
      for (const layout of layouts) {
        const rows = threeJobs.flatMap((job) => [...layout(job, mark), ...description]);
        assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
        assert.equal(parse([["Experience", ...rows].join("\n")]).fields.currentRole, "Developer");
      }
    }
  }
});

test("a job marked ● or ▪ on a later line keeps its own title, employer and dates", () => {
  const layouts = [
    ([title, employer, date]: string[], mark: string) => [employer, `${mark} ${title} | ${date}`],
    ([title, employer, date]: string[], mark: string) => [`${employer} | ${date}`, `${mark} ${title}`],
    ([title, employer, date]: string[], mark: string) => [`${title} | ${date}`, `${mark} ${employer}`],
    ([title, employer, date]: string[], mark: string) => [date, `${mark} ${title} at ${employer}`],
    ([title, employer, date]: string[], mark: string) => [`${title} at ${employer}`, `${mark} Full-time, ${date}`],
    ...orders.flatMap((order) =>
      [1, 2].map((marked) => (job: string[], mark: string) =>
        order.map((i, at) => (at === marked ? `${mark} ${job[i]}` : job[i])),
      ),
    ),
  ];
  for (const mark of marks) {
    for (const description of [[], ["▪ Built billing tools"], ["● Platform team"], ["• Mentored an intern"]]) {
      for (const layout of layouts) {
        for (const count of [1, 3]) {
          const rows = threeJobs.slice(0, count).flatMap((job) => [...layout(job, mark), ...description]);
          assert.deepEqual(jobNames(rows), threeNames.slice(0, count), rows.join(" / "));
        }
      }
    }
  }
  const described = threeJobs.flatMap(([title, employer, date]) => [employer, `● ${title}`, date, "Built billing tools for shops"]);
  assert.deepEqual(jobNames(described), threeNames);
  const wrapped = ["• Moved every record to the", "new store, 2018 – 2019"];
  const dated = threeJobs.flatMap(([title, employer, date]) => [`${title} at ${employer}`, `● ${date}`, ...wrapped]);
  assert.deepEqual(jobNames(dated), threeNames);
});

test("a marked title may hold small words that a sentence would", () => {
  const rows = ["● Assistant to the Director at Kite Works | 2024 – Present", "▪ Worked with the lead designer at Fern Labs, 2018 – 2019"];
  assert.deepEqual(jobNames(rows), ["Assistant to the Director, Kite Works, 2024"]);
});

test("marked jobs keep an unfamiliar title and the jobs after it", () => {
  for (const order of orders) {
    const jobs = [["Barista", ...threeJobs[0].slice(1)], ...threeJobs.slice(1)];
    const rows = jobs.flatMap((job) => order.map((i, at) => (at ? job[i] : `● ${job[i]}`)));
    assert.deepEqual(jobNames(rows), ["Barista, Kite Works, 2024", ...threeNames.slice(1)], rows.join(" / "));
  }
});

test("a resume that marks only some jobs keeps them all in order, each with its descriptions", () => {
  for (const mark of marks) {
    const plainFirst = [
      "Developer at Kite Works | 2024 – Present",
      `${mark} Built billing tools`,
      "Other experience",
      `${mark} Intern at Walnut Press | 2022 – 2023`,
      `${mark} Designer`,
      "Fern Labs",
      "2020 – 2021",
      `${mark} Drew the 2018 – 2019 catalogue`,
    ];
    const markedFirst = [
      `${mark} Developer`,
      "Kite Works",
      "2024 – Present",
      `${mark} Built billing tools`,
      `${mark} Ran the 2018 – 2019 migration`,
      "Intern at Walnut Press",
      "2022 – 2023",
      `${mark} Wrote the staff guide`,
      "Designer at Fern Labs",
      "2020 – 2021",
      `${mark} Drew the 2018 – 2019 catalogue`,
    ];
    for (const rows of [plainFirst, markedFirst]) {
      assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
      const { workHistory } = parse([["Experience", ...rows].join("\n")]);
      assert.match(workHistory[0].highlights?.[0].text ?? "", /^Built billing tools\b/);
      assert.equal(workHistory[2].highlights?.[0].text, "Drew the 2018 – 2019 catalogue");
    }
    const between = [`${mark} Developer at Kite Works | 2024 – Present`, "Intern at Walnut Press | 2022 – 2023", `${mark} Designer at Fern Labs | 2020 – 2021`];
    assert.deepEqual(jobNames(between), threeNames);
  }
});
