import assert from "node:assert/strict";
import { test } from "node:test";
import { search } from "./index.ts";
import { parse } from "./parse.ts";

const activities = [
  "- 2024 Hackathon winner",
  "– 2024 exchange term in Oslo",
  "- May 2024 Hackathon winner",
  "- 2024: Hackathon winner",
];

test("a dated award or activity is neither an education date nor a school or degree", () => {
  for (const [date, year, bullets] of [
    ["May 2024", 2024, [
      "- 2025 | Alumni award",
      "- 2025 | University Medal",
      "- 2025 | University Medal, Engineering",
      "- 2025 | Master's thesis prize",
      "- 2025 | Master's thesis prize, Physics",
      "- 2025 | Mentor | Master's thesis prize",
      "- 2025 | Host | University Medal",
      "- 2025 | Alumni award, Computing",
      "- 2025 | Grade 12 tutor",
      "- 2025, College radio host",
      "- 2025 | Volunteer, Westbridge College",
      "- 2025 100% attendance award",
      "- Sep 2025 | Alumni award",
    ]],
    ["05/2024", 2024, ["- 2025 | Alumni award"]],
    ["2024", 2024, ["- 2024 | Dean's list"]],
    ["2022", 2022, ["- 2024 | Hackathon winner", ...activities]],
    ["Sep 2022", 2022, activities],
    ["May 2022", 2022, activities],
  ] as const) {
    for (const bullet of bullets) {
      for (const name of ["Northlake University", "Bachelor of Science"]) {
        const line = `${name} | ${date}`;
        const result = parse([`Education\n${line}\n${bullet}`]);
        const field = name === "Northlake University" ? "school" : "degree";
        assert.deepEqual(result.fields, { [field]: name, graduationYear: year }, `${line}\n${bullet}`);
        assert.deepEqual(result.evidence.graduationYear, [1], bullet);
        assert.deepEqual(result.education, { evidence: [] }, bullet);
        assert.deepEqual(search(result.index, bullet), [2], bullet);
      }
    }
  }
});

test("activities between a school and its degree do not supply or hide the degree", () => {
  const result = parse([`Education
Northlake University | May 2024
- 2024 Award for leadership
- 2025 | Master's thesis prize
- 2025 | University Medal
Bachelor of Science`]);
  assert.equal(result.fields.degree, "Bachelor of Science");
  assert.deepEqual(result.evidence.degree, [5]);
  assert.deepEqual(result.evidence.graduationYear, [1]);
});

test("an activity cannot hide a degree or graduation label in a separate column", () => {
  const read = (columns: string) => parse([`Education\nNorthlake University | 2020\n– 2024 | ${columns}`]);
  const range = { startDate: "2020", endDate: "2024", evidence: [1, 2] };
  for (const columns of ["Mentor | Bachelor of Science", "Host | Master's thesis prize | Bachelor of Science"]) {
    const result = read(columns);
    assert.deepEqual(result.education, range, columns);
    assert.deepEqual(result.fields, { school: "Northlake University", degree: "Bachelor of Science", graduationYear: 2024 });
    assert.deepEqual(result.evidence.degree, [2]);
    assert.deepEqual(result.evidence.graduationYear, [1, 2]);
  }
  for (const label of ["Expected graduation: May 2025", "May 2025 (expected)", "Graduation date:\nMay 2025"]) {
    const result = read(`Winner | ${label}`);
    assert.deepEqual(result.education, range, label);
    assert.equal(result.fields.graduationYear, 2025);
    assert.deepEqual(result.evidence.graduationYear, label.includes("\n") ? [2, 3] : [2]);
  }
});

test("a nearby honour or activity name does not erase a wrapped enrollment", () => {
  for (const [start, continuation, endDate = "2024", degree] of [
    ["2020", "– 2024 | Dean's list"],
    ["2024", "- 2024 | Toronto, Ontario"],
    ["2020", "– 2024 | Boston, MA | Alumni award"],
    ["May 2023", "- 2024 | Volunteer State Community College"],
    ["Sep 2020", "- 2024 | Bachelor of Science | University Medal", "2024", "Bachelor of Science"],
    ["Sep 2020", "– 2024 | Bachelor of Science | University of Westbridge Medal", "2024", "Bachelor of Science"],
    ["Sep 2020", "– 2024 | Toronto, Ontario | Master's thesis prize | Bachelor of Science", "2024", "Bachelor of Science"],
    ["2020", "- 2024 | Bachelor of Science, Merit Scholarship"],
    ["2020", "- 2024 | Winner, SD"],
    ["2020", "- 2024 | Mentor, Ohio"],
    ["Sep 2020", "– May 2024 | Mentor, Ohio, USA", "May 2024"],
    ["2020", "- 2024 | Winner, SD, USA"],
    ["Sep 2023", "- 2024 | Exchange semester"],
    ["Sep 2020", "- 2024 | Bachelor of Science with scholarship"],
  ]) {
    const result = parse([`Education\nNorthlake University | ${start}\n${continuation}`]);
    assert.deepEqual(result.education, { startDate: start, endDate, evidence: [1, 2] }, continuation);
    if (degree) {
      assert.equal(result.fields.degree, degree, continuation);
      assert.deepEqual(result.evidence.degree, [2]);
    }
    assert.equal(result.fields.graduationYear, 2024);
    assert.deepEqual(result.evidence.graduationYear, [1, 2]);
  }
});

test("a separate award after a wrapped end supplies neither a missing school nor a missing degree", () => {
  for (const [field, name, endDate, award] of [
    ["degree", "Bachelor of Science", "2024", "University Medal, Engineering"],
    ["school", "Pine University", "2024", "Master's thesis prize"],
    ["school", "Pine University", "Present", "Master's thesis prize"],
  ]) {
    const rows = `Education\n${name} | Sep 2020\n– ${endDate} | Boston, MA`;
    const fields = endDate === "Present" ? { [field]: name } : { [field]: name, graduationYear: 2024 };
    const evidence = endDate === "Present" ? { [field]: [1] } : { [field]: [1], graduationYear: [1, 2] };
    for (const text of [rows, `${rows} | ${award}`]) {
      const result = parse([text]);
      assert.deepEqual(result.fields, fields, text);
      assert.deepEqual(result.evidence, evidence, text);
      assert.deepEqual(result.education, { startDate: "Sep 2020", endDate, evidence: [1, 2] }, text);
      assert.deepEqual(search(result.index, award), text === rows ? [] : [2], text);
    }
  }
});

test("a bullet before a school or degree is left out of what is suggested", () => {
  for (const mark of ["●", "▪", "-", "*", "•"]) {
    const bullet = (text: string) => `${mark} ${text}`;
    const noDates = { evidence: [] };
    const cases: [string[], Record<string, unknown>, Record<string, number[]>, unknown][] = [
      [[bullet("Northlake University")], { school: "Northlake University" }, { school: [1] }, noDates],
      [[bullet("B.Sc. (Co-op)")], { degree: "B.Sc. (Co-op)" }, { degree: [1] }, noDates],
      [
        [bullet("Northlake University | 2022 – 2026"), bullet("Bachelor of Science | 2022 – 2026")],
        { school: "Northlake University", degree: "Bachelor of Science", graduationYear: 2026 },
        { school: [1], degree: [2], graduationYear: [1] },
        { startDate: "2022", endDate: "2026", evidence: [1] },
      ],
      [
        [bullet("Northlake University"), bullet("Bachelor of Science")],
        { school: "Northlake University", degree: "Bachelor of Science" },
        { school: [1], degree: [2] },
        noDates,
      ],
    ];
    for (const [lines, fields, evidence, education] of cases) {
      const text = ["Education", ...lines];
      const result = parse(text);
      assert.deepEqual(result.fields, fields, text.join("\n"));
      assert.deepEqual(result.evidence, evidence, text.join("\n"));
      assert.deepEqual(result.education, education, text.join("\n"));
      // What the suggestion points at stays as the file holds it, mark included.
      assert.deepEqual(result.lines.slice(1).map((line) => line.text), lines, text.join("\n"));
    }
  }
});

test("a year after ●, ▪ or • under a dated school neither ends its dates nor changes the graduation year", () => {
  for (const mark of ["●", "▪", "•"]) {
    for (const bullet of ["2025 | Alumni award", "2024 | Dean's list", "2024 exchange term in Oslo"]) {
      const text = `Education\nNorthlake University | May 2024\n${mark} ${bullet}`;
      const result = parse([text]);
      assert.deepEqual(result.fields, { school: "Northlake University", graduationYear: 2024 }, text);
      assert.deepEqual(result.evidence, { school: [1], graduationYear: [1] }, text);
      assert.deepEqual(result.education, { evidence: [] }, text);
    }
  }
});

const marks = ["●", "▪", "•"];

test("a marked award or activity supplies neither a missing school nor a missing degree", () => {
  for (const [name, field, date, awards] of [
    ["Northlake University", "school", "May 2024", [
      "2025 | Master's thesis prize",
      "Master's thesis prize | 2025",
      "May 2025: Master's thesis prize in Physics",
      "2025 | Master's thesis, University Prize",
      "Master's thesis | University Prize | 2025",
      "Best Master's essay, 2025",
    ]],
    ["Bachelor of Science", "degree", "May 2024", [
      "2025 | University Medal",
      "University Medal, 2025",
      "(2025) University Medal (Engineering)",
      "University Medal Winter 2025",
      "2024 – 2025 | University Medal",
      "2025 | University Entrance Scholarship",
      "2025 | University Honours List",
      "2025 | Toronto, ON | University Medal",
      "2025 | First place, College math contest",
      "Dean's list, College of Engineering | 2025",
      "2025: Exchange term in Oslo, Westbridge College",
      "College radio host | 2025",
      "University Medal",
    ]],
  ] as const) {
    for (const mark of marks) {
      for (const award of awards) {
        // Without a date above it, the award's own year must not become the graduation year.
        for (const [line, year] of [[`${name} | ${date}`, { graduationYear: 2024 }], [name, {}]] as const) {
          const text = `Education\n${line}\n${mark} ${award}`;
          const result = parse([text]);
          assert.deepEqual(result.fields, { [field]: name, ...year }, text);
          assert.deepEqual(result.education, { evidence: [] }, text);
          assert.deepEqual(search(result.index, award), [2], text);
        }
      }
    }
  }
});

test("a school or degree after or beside a marked award is still read", () => {
  const school = "Northlake University";
  const degree = "Bachelor of Science";
  for (const mark of marks) {
    for (const [lines, fields] of [
      [[school, `${mark} 2025 | Master's thesis prize`, `${mark} ${degree} | 2026`], { school, degree, graduationYear: 2026 }],
      [[degree, `${mark} 2025 | University Medal`, `${mark} ${school} | 2026`], { degree, school, graduationYear: 2026 }],
      [[`${mark} ${degree} | University Medal | 2026`], { degree, graduationYear: 2026 }],
      [[`${mark} ${degree} (Honours) with University Medal, 2026`], { degree: `${degree} (Honours)`, graduationYear: 2026 }],
      [[`${mark} ${degree}, Minor in Physics, University Medal`], { degree: `${degree}, Minor in Physics` }],
      [[`${mark} ${school} (President's Scholarship) | 2026`], { school, graduationYear: 2026 }],
      [[`${mark} ${school} on a full scholarship | 2026`], { school, graduationYear: 2026 }],
      [[`${mark} Scholarship student at ${school} | 2026`], { school, graduationYear: 2026 }],
      [[`${mark} University Medal | ${degree} | 2026`], { degree, graduationYear: 2026 }],
      [[`${mark} Volunteer State Community College | 2026`], { school: "Volunteer State Community College", graduationYear: 2026 }],
      [[`${mark} Master of Science, Thesis | 2026`], { degree: "Master of Science, Thesis", graduationYear: 2026 }],
      [[school, `${mark} 2024 | Winner | Expected graduation: May 2025`], { school, graduationYear: 2025 }],
      [[school, `${mark} Graduated May 2024 with University Medal`], { school, graduationYear: 2024 }],
    ] as const) {
      const text = ["Education", ...lines].join("\n");
      assert.deepEqual(parse([text]).fields, fields, text);
    }
  }
});

test("a marked date range under a school is still its enrollment", () => {
  for (const mark of marks) {
    const result = parse([`Education\nNorthlake University\n${mark} 2022 – 2026`]);
    assert.deepEqual(result.fields, { school: "Northlake University", graduationYear: 2026 }, mark);
    assert.deepEqual(result.education, { startDate: "2022", endDate: "2026", evidence: [2] }, mark);
  }
});

test("a marked faculty between a school and its degree does not hide the degree", () => {
  for (const mark of [...marks, "-", "*"]) {
    for (const faculty of ["School of Engineering", "College of Arts | GPA 3.9", "Institute of Design"]) {
      for (const school of ["Northlake University", `${mark} Northlake University`]) {
        const text = `Education\n${school}\n${mark} ${faculty}\n${mark} Bachelor of Science | 2022 – 2026`;
        const result = parse([text]);
        assert.deepEqual(result.fields, { school: "Northlake University", degree: "Bachelor of Science", graduationYear: 2026 }, text);
        assert.deepEqual(result.evidence, { school: [1], degree: [3], graduationYear: [3] }, text);
        assert.deepEqual(result.education, { startDate: "2022", endDate: "2026", evidence: [3] }, text);
      }
    }
    // Another school does not lend its degree to the first one.
    const other = `Education\nNorthlake University\n${mark} Pine University\n${mark} Bachelor of Science | 2022 – 2026`;
    assert.deepEqual(parse([other]).fields, { school: "Northlake University" }, other);
  }
});
