import assert from "node:assert/strict";
import { test } from "node:test";
import { jobNames, marks, orders, readAll, threeJobs, threeNames } from "./markedJobs.ts";

test("a job read right without its mark keeps its title, employer and dates with it", () => {
  const layouts = [
    ([title, employer, date]: string[]) => [`${title} at ${employer} | ${date}`],
    ([title, employer, date]: string[]) => [`${title} at ${employer}`, date],
    ([title, employer, date]: string[]) => [date, `${title} at ${employer}`],
    ([title, employer, date]: string[]) => [`${title} | ${date}`, employer],
    ([title, employer, date]: string[]) => [`${employer} | ${date}`, title],
    ...orders.map((order) => (job: string[]) => order.map((i) => job[i])),
  ];
  const want = threeJobs.map((job) => job.join(", "));
  for (const mark of marks) {
    const descriptions = [
      ["• Worked on billing with the", "lead designer on call"],
      ["• Moved every record to the", "new store, 2018 – 2019"],
      ["Built billing tools for shops"],
      ["Wrote the docs."],
      [`${mark} Worked on billing with the`, "lead designer on call"],
    ];
    for (const description of descriptions) {
      for (const layout of layouts) {
        for (const at of layout(threeJobs[0]).keys()) {
          const rows = threeJobs.flatMap((job) => [...layout(job).map((row, i) => (i === at ? `${mark} ${row}` : row)), ...description]);
          const { jobs, role } = readAll(["Experience", ...rows]);
          assert.deepEqual(jobs, want, rows.join(" / "));
          assert.equal(role, "Developer", rows.join(" / "));
        }
      }
    }
  }
});

test("a job with more marked lines than the first is kept, but two marked descriptions never make one", () => {
  const first = "Developer at Kite Works | 2024 – Present";
  const pairs = [
    ["Hackathon Winner, 2018 – 2019", "Assistant to two managers"],
    ["Ran the 2018 – 2019 migration", "Assistant to two managers"],
    ["Moved billing to the cloud | 2018 – 2019", "Assistant to two managers"],
    ["Entrance award, 2018 – 2019", "Shift lead"],
  ];
  for (const mark of marks) {
    const marked = (rows: string[]) => rows.map((row) => `${mark} ${row}`);
    for (const pair of pairs) {
      for (const rows of [[first, ...marked(pair)], marked([first, ...pair])]) {
        assert.deepEqual(jobNames(rows), threeNames.slice(0, 1), rows.join(" / "));
      }
    }
    // Below a job on two marked lines, only the wording can tell two descriptions from a job.
    for (const pair of pairs.slice(1, 3)) {
      const rows = marked(["Developer at Kite Works", "2024 – Present", ...pair]);
      assert.deepEqual(jobNames(rows), threeNames.slice(0, 1), rows.join(" / "));
    }
    for (const title of ["Intern", "Research assistant", "Assistant to the Director", "Design for Manufacturing Engineer"]) {
      for (const job of [
        [`${title} | 2022 – 2023`, "Walnut Press"],
        [`${title} at Walnut Press`, "2022 – 2023"],
        ["Walnut Press", `${title} | 2022 – 2023`],
      ]) {
        const rows = [first, ...marked([...pairs[0], ...job, "Built billing tools"])];
        assert.deepEqual(jobNames(rows), [threeNames[0], `${title}, Walnut Press, 2022`], rows.join(" / "));
      }
    }
    const second = jobNames([first, `${mark} Machine learning engineer at Walnut Press | 2022 – 2023`])[1];
    assert.equal(second, "Machine learning engineer, Walnut Press, 2022");
    for (const title of ["Machine learning engineer", "Certified Assistant to the Director"]) {
      for (const order of orders) {
        const rows = marked(order.map((i) => [title, "Kite Works", "2024 – Present"][i]));
        assert.deepEqual(jobNames(rows), [`${title}, Kite Works, 2024`], rows.join(" / "));
      }
    }
  }
});
