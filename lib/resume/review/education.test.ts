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
  for (const [name, end, award] of [
    ["Bachelor of Science", "2024", "University Medal, Engineering"],
    ["Pine University", "2024", "Master's thesis prize"],
    ["Pine University", "Present", "Master's thesis prize"],
  ]) {
    const rows = `Education\n${name} | Sep 2020\n– ${end} | Boston, MA`;
    const before = parse([rows]);
    const result = parse([`${rows} | ${award}`]);
    assert.deepEqual(result.fields, before.fields);
    assert.deepEqual(result.evidence, before.evidence);
    assert.deepEqual(result.education, before.education);
    assert.deepEqual(search(result.index, award), [2]);
  }
});
