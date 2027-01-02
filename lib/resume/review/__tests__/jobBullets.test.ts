import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "../parse.ts";
import { jobNames, marks, orders, readAll, threeJobs, threeNames } from "./markedJobs.ts";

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
    for (const two of [
      [`${mark} Developer at Kite Works, 2024 – Present`, `${mark} Built billing tools`, "Intern | 2022 – 2023", "Walnut Press"],
      [`${mark} Kite Works`, "Developer | 2024 – Present", `${mark} Intern at Walnut Press, 2022 – 2023`],
      ["Developer | 2024 – Present", "Kite Works", `${mark} Platform team`, "Intern | 2022 – 2023", "Walnut Press"],
    ]) {
      assert.deepEqual(jobNames(two), threeNames.slice(0, 2), two.join(" / "));
    }
  }
});

test("a marked job is read whatever small words its title holds", () => {
  const layouts = [
    ([title, employer, date]: string[]) => [`${title} | ${employer} | ${date}`],
    ([title, employer, date]: string[]) => [`${employer} | ${title} | ${date}`],
    ([title, employer, date]: string[]) => [`${title} at ${employer} | ${date}`],
    ...orders.map((order) => (job: string[]) => order.map((i) => job[i])),
  ];
  const above = ["Developer at Kite Works | 2024 – Present", "▪ Ran the 2018 – 2019 migration"];
  const titles = ["Design for Manufacturing Engineer", "AI for Good Researcher", "Business to Business Sales Representative"];
  for (const mark of marks) {
    for (const title of titles) {
      for (const layout of layouts) {
        const [first, ...rest] = layout([title, "Pine Labs", "2021 – 2022"]);
        const rows = [`${mark} ${first}`, ...rest];
        assert.deepEqual(jobNames(rows), [`${title}, Pine Labs, 2021`], rows.join(" / "));
        if (!rest.length) assert.deepEqual(jobNames([...above, ...rows]), ["Developer, Kite Works, 2024", `${title}, Pine Labs, 2021`]);
      }
    }
    // Opens like a description, but each part has its own place.
    for (const title of ["Applied AI for Good Researcher", "Certified Business to Business Sales Representative"]) {
      const rows = [...above, `${mark} ${title} | Pine Labs | 2021 – 2022`];
      assert.deepEqual(jobNames(rows), ["Developer, Kite Works, 2024", `${title}, Pine Labs, 2021`]);
    }
  }
});

test("a marked title that opens like a description is read on lines of its own", () => {
  const layouts = [
    ([title, employer, date]: string[]) => [`${title} at ${employer}`, date],
    ([title, employer, date]: string[]) => [date, `${title} at ${employer}`],
    ([title, employer, date]: string[]) => [`${title} | ${date}`, employer],
    ([title, employer, date]: string[]) => [employer, `${title} | ${date}`],
    ...orders.map((order) => (job: string[]) => order.map((i) => job[i])),
  ];
  const titles = [
    "Applied AI for Health Researcher",
    "Embedded Systems for Healthcare Engineer",
    "United Way for Youth Coordinator",
    "Certified Business to Business Sales Representative",
    "Certified Assistant to the Director",
    "Business to Business Sales Representative",
  ];
  for (const mark of marks) {
    for (const title of titles) {
      for (const layout of layouts) {
        const markTitle = (job: string[]) => layout(job).map((row) => (row.includes(job[0]) ? `${mark} ${row}` : row));
        const rows = markTitle([title, "Pine Labs", "2021 – Present"]);
        const want = [`${title}, Pine Labs, 2021`];
        assert.deepEqual(jobNames(rows), want, rows.join(" / "));
        assert.deepEqual(jobNames([...rows, `${mark} Ran the 2018 – 2019 migration`]), want, rows.join(" / "));
        const below = [...markTitle(threeJobs[0]), ...rows];
        assert.deepEqual(jobNames(below), [threeNames[0], ...want], below.join(" / "));
      }
    }
    const markEmployer = [threeJobs[0], ["Certified Business to Business Sales Representative", "Pine Labs", "2021 – 2022"]];
    const unmarkedTitles = markEmployer.flatMap(([title, employer, date]) => [title, `${mark} ${employer}`, date]);
    assert.deepEqual(jobNames(unmarkedTitles), [threeNames[0], "Certified Business to Business Sales Representative, Pine Labs, 2021"]);
    const employer = ["Developer", `${mark} Allied health partners`, "2024 – Present"];
    assert.deepEqual(jobNames(employer), ["Developer, Allied health partners, 2024"]);
    const covered = ["Developer at Kite Works | 2024 – Present", `${mark} Filled in for team lead at North Clinic, 2018 – 2019`];
    assert.deepEqual(jobNames(covered), threeNames.slice(0, 1));
  }
});

test("a marked description that names a role never replaces a complete job or adds one", () => {
  const layouts = [
    ([title, employer, date]: string[]) => [`${title} at ${employer} | ${date}`],
    ([title, employer, date]: string[]) => [`${title} at ${employer}`, date],
    ([title, employer, date]: string[]) => [date, `${title} at ${employer}`],
    ([title, employer, date]: string[]) => [title, `${employer} | ${date}`],
    ([title, employer, date]: string[]) => [`${title} | ${date}`, employer],
    ([title, employer, date]: string[]) => [employer, `${title} | ${date}`],
    ...orders.map((order) => (job: string[]) => order.map((i) => job[i])),
  ];
  const descriptions = [
    "Worked for Senior Designer at Rose Labs",
    "Built workflows for Product Manager at Rose Labs",
    "Filled in for Team Lead at North Clinic, 2018 – 2019",
  ];
  const jobs = [["Content Designer", "Rose Labs", "2022 – Present"], ["Intern", "Walnut Press", "2020 – 2021"]];
  const names = ["Content Designer, Rose Labs, 2022", "Intern, Walnut Press, 2020"];
  for (const mark of marks) {
    for (const description of descriptions) {
      for (const layout of layouts) {
        for (const count of [1, 2]) {
          const rows = jobs.slice(0, count).flatMap((job) => [...layout(job), `${mark} ${description}`]);
          assert.deepEqual(jobNames(rows), names.slice(0, count), rows.join(" / "));
        }
      }
    }
  }
});

test("a description marked like a line of each job never stands in for an employer, title or date", () => {
  const rows = [
    ...["Product Designer", "● Peak Works", "2023 – Present", "● Ran the 2018 – 2019 migration"],
    ...["Software Developer", "● Cedar Labs", "2021 – 2023", "● Ran the 2018 – 2019 migration"],
  ];
  const [, second] = parse([["Experience", ...rows].join("\n")]).workHistory;
  assert.deepEqual([second.position, second.company, second.startDate, second.endDate], ["Software Developer", "Cedar Labs", "2021", "2023"]);
  const descriptions = [
    "Ran the 2018 – 2019 migration",
    "Moved records to the new store, 2018 – 2019",
    "Moved billing to the cloud | 2018 – 2019",
    "Worked with the lead designer",
    "Spoke at the founder night",
  ];
  for (const mark of marks) {
    for (const description of descriptions) {
      for (const order of orders) {
        for (const at of [0, 1, 2]) {
          const jobs = threeJobs.flatMap((job) => [...order.map((i, k) => (k === at ? `${mark} ${job[i]}` : job[i])), `${mark} ${description}`]);
          assert.deepEqual(jobNames(jobs), threeNames, jobs.join(" / "));
        }
      }
    }
  }
  // Its own dates are not a range, so it has none to read.
  const undated = ["Developer at Kite Works | 2024 – Present", "● Ran the 2018 – 2019 migration", "Intern at Walnut Press", "Summer 2022"];
  assert.deepEqual(jobNames(undated), threeNames.slice(0, 1));
});

test("a job with no mark on it stays as it is when the first job or a description misleads", () => {
  const sentence = "● Worked with the lead writer at Pine Labs, 2018 – 2019";
  const underLabel = threeJobs.flatMap(([title, employer, date]) => [date, title, employer, sentence]);
  assert.deepEqual(jobNames(["Selected roles", ...underLabel]), threeNames);
  const certified = ["● Worked with the lead writer", "● Platform team", "2022 – 2023", "Certified Kitchen Designer", "Walnut Press"];
  const names = jobNames(["Selected roles", "2024 – Present", "Developer", "Kite Works", ...certified, "● Ran the 2018 – 2019 migration"]);
  assert.deepEqual(names, [threeNames[0], "Certified Kitchen Designer, Walnut Press, 2022"]);
  const wrongEmployer = [
    ...["Kite Works", "Developer", "2024 – Present", "● Platform team"],
    ...["Walnut Press", "Intern", "2022 – 2023", "● Shipped Billing 2.0 | 2018 – 2019", "● Platform team", "● Shipped Billing 2.0"],
    ...["Fern Labs", "Designer", "2020 – 2021", "● Moved records to the new store, 2018 – 2019", "● Worked with the lead writer, 2018 – 2019"],
    ...["Pine Labs", "Tutor", "2016 – 2017", "● Hackathon Winner, 2015 – 2016", "● Platform team"],
  ];
  const wrongDates = [
    ...["2024 – Present", "Barista at Kite Works", "● Best Booth | 2018 – 2019", "● Assistant to two managers", "● Spoke at the founder night"],
    ...["2022 – 2023", "Intern at Walnut Press", "● Rebuilt the 2018 – 2019 course site", "● Wrote unit tests"],
    ...["2020 – 2021", "Designer at Fern Labs", "● Chaired the 2018 – 2019 student council"],
  ];
  for (const rows of [wrongEmployer, wrongDates]) assert.ok(jobNames(rows).includes(threeNames[2]), rows.join(" / "));
  assert.ok(jobNames(wrongEmployer).includes(threeNames[1]));
});

test("a description above a marked date never takes the job below it", () => {
  const award = "• Hackathon Winner, 2018 – 2019";
  for (const mark of marks) {
    for (const first of [`${mark} Developer | 2024 – Present`, "Developer | 2024 – Present"]) {
      const rows = [first, "Kite Works", award, `${mark} 2022 – 2023`, "Intern at Walnut Press"];
      assert.deepEqual(readAll(["Experience", ...rows]).jobs, threeJobs.slice(0, 2).map((job) => job.join(", ")), rows.join(" / "));
    }
  }
});
