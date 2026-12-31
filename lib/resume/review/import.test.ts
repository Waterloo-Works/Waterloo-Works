import assert from "node:assert/strict";
import { test } from "node:test";
import { strToU8, zipSync } from "fflate";
import { profileFields } from "../../profile/profileFields.ts";
import { proposals, selectedChanges, type Editable } from "./choices.ts";
import { docMime, extract } from "./extract.ts";
import { search } from "./index.ts";
import { parse } from "./parse.ts";

const draft: Editable = {
  currentRole: "",
  skills: [],
  location: "",
  school: "",
  degree: "",
  graduationYear: null,
  linkedinUrl: "",
  githubUrl: "",
  personalWebsite: "",
  experienceSummary: "",
};

// Resume review preselects a proposed year when the profile has none.
test("an open enrollment has no graduation year unless the resume gives one", () => {
  for (const dates of ["Sep 2022 – Present", "2022 to Current", "2022 - now"]) {
    const review = parse([`Education\nNorthlake University | ${dates}`]);
    assert.equal(review.fields.graduationYear, undefined, dates);
    assert.equal(review.education.startDate, dates.split(/ – | to | - /)[0]);
  }
  const entry = "Education\nNorthlake University | Sep 2022 – Present";
  for (const label of ["Expected graduation: April 2027", "Graduating 2027", "Class of 2027"]) {
    const review = parse([`${entry}\nBachelor of Science\n${label}`]);
    const year = proposals(review, draft).find((choice) => choice.key === "graduationYear");
    assert.ok(year);
    assert.equal(year.value, "2027");
    assert.equal(year.checked, true);
    assert.deepEqual(year.evidence.map((id) => review.lines[id].text), [label]);
  }
  assert.equal(parse([`${entry} (Expected 2027)`]).fields.graduationYear, 2027);
});

test("an explicit graduation year beats an earlier completed range", () => {
  const entry = "Education\nNorthlake University | Sept. 2021 – April 2025";
  assert.equal(parse([entry + "\nMaster of Science, Expected 2027"]).fields.graduationYear, 2027);
  assert.equal(parse([entry]).fields.graduationYear, 2025);
});

// A wrap or a comma inside a skill must not create extra preselected chips.
test("keep grouped and wrapped skills whole without merging distinct rows", () => {
  const review = parse([`Skills
Languages: Python (NumPy, Pandas), SQL [Postgres,
MySQL], TypeScript
React, Next.js, Ruby on
Rails, Django
Tools: Docker, Google
Cloud, Git
Google Sheets
• Power BI
• Git`]);
  assert.deepEqual(review.fields.skills, [
    "Python (NumPy, Pandas)", "SQL [Postgres, MySQL]", "TypeScript", "React", "Next.js",
    "Ruby on Rails", "Django", "Docker", "Google Cloud", "Git", "Google Sheets", "Power BI",
  ]);
  assert.deepEqual(review.evidence.skills, [1, 2, 3, 4, 5, 6, 7, 8]);
});

test("the next section stays searchable but never becomes a listed skill", () => {
  const headings = [
    "Hobbies", "Awards & Honours", "Volunteer Experience", "Languages", "Campus Activities:", "COMMUNITY OUTREACH",
  ];
  for (const heading of headings) {
    const review = parse([`Technical Skills\nGo, SQL\n${heading}\nDebate club captain`]);
    assert.deepEqual(review.fields.skills, ["Go", "SQL"], heading);
    assert.deepEqual(search(review.index, "Debate club"), [3]);
    assert.notEqual(review.lines[3].section, "Skills");
  }
});

// Word uses w:tab both for paragraph layout and for a separator in the document text.
test("DOCX tab stops leave headings intact while typed tabs separate columns", async () => {
  const rows = [
    ["Experience"], ["Software Developer", "Kite Works", "2025 – Present"],
    ["Education"], ["Northlake University", "2022 – 2027"], ["Skills"], ["Go", "SQL"],
  ];
  const layout = '<w:pPr><w:tabs><w:tab w:val="right" w:pos="9000"/></w:tabs></w:pPr>';
  const xml = [
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>',
    ...rows.map((row) => `<w:p>${layout}<w:r><w:t>${row.join("</w:t><w:tab/><w:t>")}</w:t></w:r></w:p>`),
    "</w:body></w:document>",
  ].join("");
  const bytes = zipSync({ "word/document.xml": strToU8(xml) });
  const file = new File([new Uint8Array(bytes)], "spring.docx", { type: docMime });
  const review = parse((await extract(file)).pages);
  assert.deepEqual(review.lines.map((line) => line.text), rows.map((row) => row.join(" | ")));
  assert.equal(review.fields.currentRole, "Software Developer");
  assert.equal(review.fields.school, "Northlake University");
  assert.deepEqual(review.fields.skills, ["Go", "SQL"]);
  assert.equal(review.fields.location, undefined);
});

test("programs, roles and tools cannot displace the contact details or turn a state into a degree", () => {
  const header = `Rowan Example
Software Engineering, Northlake University
B.Sc., Computer Science
Developer, Platform
Developer, Kite.works
Full stack developer | React, Node.js`;
  const education = "Education\nNorthlake University | Boston, MA";
  const missing = parse([`${header}\n${education}`]);
  assert.deepEqual(proposals(missing, draft).map((choice) => choice.key), ["school"]);
  const review = parse([`${header}\nBoston, MA | rowan.example\n${education}\nMA in Economics`]);
  assert.equal(review.fields.location, "Boston, MA");
  assert.equal(review.fields.personalWebsite, "https://rowan.example");
  assert.equal(review.fields.degree, "MA in Economics");
  const linked = parse(["Rowan Example\nKite.dev\nhttps://rowan.example/work | github.com/rowan"]);
  assert.equal(linked.fields.personalWebsite, "https://rowan.example/work");
  assert.equal(linked.fields.githubUrl, "https://github.com/rowan");
});

// A PDF glyph can map to NUL, which PostgreSQL cannot store in a text field.
test("the selected draft and its source lines contain no file controls", () => {
  const review = parse(["Edu\u0000cation\nNorth\u0000lake University\nSkills: Py\u0000thon, G\u001fit"]);
  const skills = review.fields.skills;
  assert.ok(Array.isArray(skills));
  const patch = selectedChanges(proposals(review, draft), skills, draft);
  assert.deepEqual(profileFields.parse(patch), { school: "Northlake University", skills: ["Python", "Git"] });
  assert.deepEqual(search(review.index, "Northlake"), [1]);
});

test("profile saves reject controls supplied directly but allow multiline work history", () => {
  for (const fields of [
    { school: "North\u0000lake University" },
    { skills: ["Py\u0000thon"] },
    { headline: "Software\u007f Developer" },
    { experienceSummary: "Built a\u0000 library" },
    { personalWebsite: "https://rowan.example/\u0000work" },
  ]) assert.equal(profileFields.safeParse(fields).success, false, JSON.stringify(fields));
  const history = { experienceSummary: "Developer at Kite Works\r\nIntern at Walnut Press" };
  assert.deepEqual(profileFields.parse(history), history);
});
