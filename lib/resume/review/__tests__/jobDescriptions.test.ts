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

const analyst = ["Analyst at Birch Works | 2020 – 2021"];
const analystRead = "Analyst, Birch Works, 2020 – 2021";
const developerRead = "Developer, Pine Labs, 2022 – Present";

test("a marked description never replaces the first job, whether the heading shares its line or not", () => {
  for (const mark of marks) {
    const description = `${mark} Worked with the lead designer at Fern Labs`;
    const files = [
      ...["Experience", "Experience:", "Work Experience"].map((heading) => [heading, "Developer", "Pine Labs | 2022 – Present"]),
      ["Experience: Developer", "Pine Labs | 2022 – Present"],
      ["Experience: Pine Labs", "Developer | 2022 – Present"],
      ["Experience: Developer at Pine Labs", "2022 – Present"],
    ];
    for (const rows of files) {
      assert.deepEqual(readAll([...rows, description]), { jobs: [developerRead], role: "Developer" }, rows.join(" / "));
    }
    const title = "Applied AI for Health Researcher";
    for (const heading of [["Experience", `${mark} ${title}`], [`Experience: ${mark} ${title}`], ["Experience", "Awards: Dean's list", `${mark} ${title}`]]) {
      const rows = [...heading, "Pine Labs", "2022 – Present", description];
      assert.deepEqual(readAll(rows), { jobs: [`${title}, Pine Labs, 2022 – Present`], role: title }, rows.join(" / "));
    }
    for (const date of [["Experience", "2022 – Present"], ["Experience: 2022 – Present"], [`Experience: ${mark} 2022 – Present`]]) {
      for (const names of [[`${mark} ${title}`, "Pine Labs"], ["Pine Labs", `${mark} ${title}`], [`${mark} ${title} at Pine Labs`]]) {
        const rows = [...date, ...names, description];
        assert.deepEqual(readAll(rows), { jobs: [`${title}, Pine Labs, 2022 – Present`], role: title }, rows.join(" / "));
        const two = [...rows, "2020 – 2021", "Analyst", "Birch Works", `${description} | 2018 – 2019`];
        assert.deepEqual(readAll(two).jobs, [`${title}, Pine Labs, 2022 – Present`, analystRead], two.join(" / "));
      }
    }
  }
});

test("a listed job stays when the description below it holds a title and an employer", () => {
  for (const mark of marks) {
    const listed = [
      [`${mark} Developer`, "Pine Labs | 2022 – Present"],
      [`${mark} Developer`, `${mark} Pine Labs | 2022 – Present`],
      [`${mark} Pine Labs`, "Developer | 2022 – Present"],
      [`${mark} Developer at Pine Labs`, "2022 – Present"],
      [`${mark} Developer`, "Pine Labs", "2022 – Present"],
    ];
    for (const job of listed) {
      for (const joined of ["at", "@", "–"]) {
        const rows = [...job, `${mark} Worked with the lead designer ${joined} Fern Labs`];
        assert.deepEqual(readAll(["Experience", ...rows]), { jobs: [developerRead], role: "Developer" }, rows.join(" / "));
        const below = ["Experience", ...analyst, ...rows];
        assert.deepEqual(readAll(below), { jobs: [analystRead, developerRead], role: "Developer" }, below.join(" / "));
      }
    }
  }
});

test("a marked action stays a description after a number or date, but a real title keeps its job", () => {
  const sentence = "Worked with the lead designer at Fern Labs";
  for (const mark of marks) {
    // A tab after the mark, or beside the date, is read as a bar.
    for (const tab of [`${mark} |`, `${mark} | |`]) {
      for (const job of [["Developer", "Pine Labs | 2022 – Present"], [`${tab} Developer at Pine Labs | 2022 – Present`]]) {
        const rows = ["Experience", ...job, `${tab} ${sentence}`];
        assert.deepEqual(readAll(rows), { jobs: [developerRead], role: "Developer" }, rows.join(" / "));
      }
    }
    for (const first of [analyst, [`${mark} ${analyst[0]}`]]) {
      for (const text of ["2. Worked at Fern Labs", "Spoke at the founder night", "Interviewed at Fern Labs"]) {
        const rows = ["Experience", ...first, `${mark} ${text} | 2022 – Present`];
        assert.deepEqual(readAll(rows), { jobs: [analystRead], role: undefined }, rows.join(" / "));
      }
      for (const join of [" at ", " AT ", " – ", " - ", ", "]) {
        const line = `Worked with the lead designer${join}Fern Labs`;
        const leading = [" | ", " · ", "・", " • ", " – ", " - ", ": ", ", ", " ("].map((s) => `2022 – Present${s}${line}`);
        for (const dated of [
          `${line} 2022 – Present`, `${line}, 2022 – Present`, `${line} | 2022 – Present`,
          `${line} · Remote | 2022 – Present`, ...leading, `· ${line} | 2022 – Present`, `1. ${line} | 2022 – Present`,
        ]) {
          const rows = ["Experience", ...first, `${mark} ${dated}`];
          assert.deepEqual(readAll(rows), { jobs: [analystRead], role: undefined }, rows.join(" / "));
        }
      }
      // One name can also hold the other.
      for (const [title, employer] of [
        ["Applied AI for Health Researcher", "Pine Labs"],
        ["Certified Business to Business Sales Representative", "Pine Labs"],
        ["United Way for Youth Coordinator", "United Way"],
        ["Certified Foods to Go Manager", "Certified Foods"],
        ["24/7 Support Engineer", "Kite Works"],
        ["24/7 Assisted Living for Seniors Coordinator", "Kite Works"],
      ]) {
        const reads = (line: string, position = title) => {
          const jobs = [analystRead, `${position}, ${employer}, 2022 – Present`];
          assert.deepEqual(readAll(["Experience", ...first, `${mark} ${line}`]), { jobs, role: position }, line);
        };
        const columns = [" · ", " | "].flatMap((s) => [`${title}${s}${employer}`, `${employer}${s}${title}`]);
        for (const names of [...columns, `${title} @ ${employer}`, `${title} at ${employer}`, `${title} AT ${employer}`]) {
          for (const line of [`${names} 2022 – Present`, `${names} | 2022 – Present`, `2022 – Present | ${names}`, `2022 – Present · ${names}`]) reads(line);
        }
        for (const join of [" – ", " - ", ", "]) {
          const line = `${title}${join}${employer}`;
          reads(`${line} | 2022 – Present`);
          reads(`2022 – Present | ${line}`);
        }
        reads(`${title} · ${employer}, 2022 – Present`);
        reads(`2022 – Present – ${title} · ${employer}`, `– ${title}`);
      }
    }
  }
});

test("a marked title or employer beside its date beats the end of a wrapped bullet above it", () => {
  for (const mark of marks) {
    const jobs = [
      [`${mark} Developer`, "Pine Labs | 2022 – Present"],
      [`${mark} Pine Labs`, "Developer | 2022 – Present"],
      [`${mark} Developer at Pine Labs`, "2022 – Present"],
      [`${mark} Developer`, "Pine Labs", "2022 – Present"],
    ];
    for (const job of jobs) {
      for (const end of ["lead designer on call", "Lead Designer", "new store", "lead designer at Fern Labs"]) {
        for (const first of [analyst, ["Analyst", "Birch Works | 2020 – 2021"], [`${mark} Analyst`, "Birch Works | 2020 – 2021"]]) {
          const rows = ["Experience", ...first, `${mark} Assisted the`, end, ...job];
          assert.deepEqual(readAll(rows), { jobs: [analystRead, developerRead], role: "Developer" }, rows.join(" / "));
        }
      }
    }
    // Nothing nearer holds the job here: the marked line is a place, or says how the job was held.
    const contract = ["Developer at Kite Works", `${mark} Full-time`, "2024 – Present", `${mark} Interviewed every intern`];
    assert.deepEqual(jobNames(contract), threeNames.slice(0, 1));
    const places = ["Kite Works", "Walnut Press"].flatMap((employer, i) => [
      ...[employer, `${mark} Toronto, ON`, ["Developer | 2024 – Present", "Intern | 2022 – 2023"][i]],
      `${mark} ${["Built billing tools", "Python, SQL"][i]}`,
    ]);
    assert.deepEqual(jobNames(places), threeNames.slice(0, 2));
  }
});

test("a description read as part of a job costs the jobs beside it nothing", () => {
  const kite = "Developer, Kite Works, 2024 – Present";
  const walnut = "Intern, Walnut Press, 2022 – 2023";
  const fern = "Designer, Fern Labs, 2020 – 2021";
  const files: [string, string[]][] = [
    ["Developer | 2024 – Present / Kite Works / ● Reports to the product manager / ● Taught the intern class / Cashier | 2022 – 2023 / Walnut Press", [kite, "Cashier, Walnut Press, 2022 – 2023"]],
    ["2024 – Present / Kite Works / Developer / ● Ran the 2018 – 2019 migration / ● Platform team / Other experience / ● Intern / Walnut Press / 2022 – 2023", [kite, walnut]],
    ["Developer at Kite Works | 2024 – Present / ● Worked with the lead designer at Pine Labs / 2022 – 2023 / Intern at Walnut Press / 2020 – 2021 / Designer at Fern Labs", [kite, walnut, fern]],
    ["Developer at Kite Works / ● 2024 – Present / ● Shift lead / ● Employee of the Year | 2018 – 2019 / Intern at Walnut Press / ● 2022 – 2023", [kite, walnut]],
    ["Barista / Kite Works / ● Organised the summer camp, 2018 – 2019 / 2022 – 2023 / Intern / Walnut Press / ● Responsible for the release process / 2020 – 2021 / Designer / Fern Labs", [walnut, fern]],
    ["● Developer at Kite Works / ● Full-time / 2024 – Present | Downtown campus / ● Intern at Walnut Press / ● Part-time / 2022 – 2023 | Downtown campus", [kite, walnut]],
    ["● Kite Works | 2024 – Present / Developer / ● Moved every record to the / new store, 2018 – 2019 / ● Walnut Press | 2022 – 2023 / Intern / ● Worked on billing with the / lead designer on call / ● Fern Labs | 2020 – 2021 / Designer / ● Moved every record to the / new store, 2018 – 2019", [kite, walnut, fern]],
  ];
  for (const mark of marks) {
    for (const [file, jobs] of files) assert.deepEqual(readAll(["Experience", ...file.replaceAll("●", mark).split(" / ")]).jobs, jobs, file);
  }
});

test("a dated distinction cannot take a name from an adjacent job, but a similar employer can date its own job", () => {
  for (const mark of marks) {
    const opening = ["Experience", `${mark} Developer`, "Kite Works | 2024 – Present"];
    const talk = `${mark} Interviewed every intern`;
    for (const award of ["Best Booth", "Top Seller", "Outstanding Contribution"]) {
      const distinction = `${mark} ${award} | 2018 – 2019`;
      const rows = [...opening, talk, distinction, `${mark} Founder`, "iLab | 2021 – 2023"];
      assert.deepEqual(readAll(rows), {
        jobs: ["Developer, Kite Works, 2024 – Present", "Founder, iLab, 2021 – 2023"], role: "Developer",
      });
      const next = [...opening, talk, distinction, "City of Kitchener", "Design lead", "2021 – 2023", `${mark} Customer support`];
      assert.deepEqual(readAll(next).jobs, ["Developer, Kite Works, 2024 – Present", "Design lead, City of Kitchener, 2021 – 2023"]);
      const after = ["Experience", "2021 – Present", "Walnut Press", "Designer", distinction, talk];
      assert.deepEqual(readAll(after), { jobs: ["Designer, Walnut Press, 2021 – Present"], role: "Designer" });
    }
    for (const title of ["Designer", "Cashier"]) {
      const employer = `${mark} Best Buy | 2018 – 2019`;
      for (const pair of [[employer, `${mark} ${title}`], [`${mark} ${title}`, employer]]) {
        // An explicit first pair leaves both orders available to an unfamiliar title like Cashier.
        const rows = ["Experience", `${mark} Developer at Kite Works | 2024 – Present`, talk, ...pair];
        assert.deepEqual(readAll(rows).jobs, ["Developer, Kite Works, 2024 – Present", `${title}, Best Buy, 2018 – 2019`]);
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
