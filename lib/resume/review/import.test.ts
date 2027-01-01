import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { strToU8, zipSync } from "fflate";
import { draftLine, draftList, draftSummary, draftUrl } from "../../profile/draftText.ts";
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
  for (const dates of ["Sep 2022 to date", "Sep 2022 –"]) {
    assert.equal(parse([`Education\nNorthlake University | ${dates}`]).fields.graduationYear, undefined);
  }
  const entry = "Education\nNorthlake University | Sep 2022 – Present";
  for (const label of ["Expected graduation: April 2027", "Graduating 2027", "Class of 2027"]) {
    const review = parse([`${entry}\nBachelor of Science\n${label}`]);
    const year = proposals(review, draft).find((choice) => choice.key === "graduationYear");
    assert.ok(year);
    assert.equal(year.value, "2027");
    assert.equal(year.checked, true);
    assert.equal(selectedChanges([year], [], draft).graduationYear, 2027);
    assert.deepEqual(year.evidence.map((id) => review.lines[id].text), [label]);
  }
  assert.equal(parse([`${entry} (Expected 2027)`]).fields.graduationYear, 2027);
});

test("an explicit graduation year beats an earlier completed range", () => {
  const entry = "Education\nNorthlake University | Sept. 2021 – April 2025";
  assert.equal(parse([entry + "\nMaster of Science, Expected 2027"]).fields.graduationYear, 2027);
  assert.equal(parse([entry + "\nMay 2027 (expected)"]).fields.graduationYear, 2027);
  assert.equal(parse([entry]).fields.graduationYear, 2025);
});

test("graduation follows the selected school and its label, not another date or school", () => {
  const first = "Education\nNorthlake University | 2021–2025";
  const second = "\nWestbridge College | Class of 2021";
  const review = parse([first + second]);
  assert.equal(review.fields.school, "Northlake University");
  assert.equal(review.fields.graduationYear, 2025);
  const stated = parse([first + "\nExpected graduation: May 2027 | Scholarship 2024" + second]);
  assert.equal(stated.fields.graduationYear, 2027);
  assert.deepEqual(stated.evidence.graduationYear, [2]);
});

test("the selected degree keeps its date across faculty and degree-first layouts", () => {
  const degrees = parse([`Education
Master of Science | 2022–2025
Northlake University
Bachelor of Science | Class of 2022
Westbridge College`]);
  assert.equal(degrees.fields.degree, "Master of Science");
  assert.equal(degrees.fields.graduationYear, 2025);
  const faculty = parse(["Education\nNorthlake University\nSchool of Computing\nBachelor of Science | Expected 2027"]);
  assert.equal(faculty.fields.school, "Northlake University");
  assert.equal(faculty.fields.degree, "Bachelor of Science");
  assert.equal(faculty.fields.graduationYear, 2027);
});

test("only the selected degree can update its graduation date at the same school", () => {
  const entry = "Education\nNorthlake University\nMaster of Science | 2023–2025";
  const review = parse([entry + "\nBachelor of Science | Graduated 2023"]);
  assert.equal(review.fields.graduationYear, 2025);
  assert.deepEqual(review.evidence.graduationYear, [2]);
  assert.equal(parse([entry + "\nMaster of Science, Expected 2026"]).fields.graduationYear, 2026);
});

test("wrapped dates retain both source lines and never turn an open range into a graduation", () => {
  const current = "Education\nNorthlake University | Sep 2022 –\nPresent";
  const review = parse([current]);
  assert.equal(review.fields.graduationYear, undefined);
  assert.equal(review.education.endDate, "Present");
  assert.deepEqual(review.education.evidence, [1, 2]);
  const stated = parse([current + "\nExpected graduation:\nApril 2027"]);
  assert.equal(stated.fields.graduationYear, 2027);
  assert.deepEqual(stated.evidence.graduationYear, [3, 4]);
  const completed = parse(["Education\nNorthlake University | 2022 –\nMay 2026"]);
  assert.equal(completed.fields.graduationYear, 2026);
  assert.deepEqual(completed.evidence.graduationYear, [1, 2]);
});

// A bullet's dash used to join the line above, as if "May 2024 - 2022" were one range.
test("a dash bullet with an earlier date never replaces the graduation year", () => {
  for (const [stated, bullets] of [
    ["May 2024", ["- 2022 Hackathon winner", "– 2022 exchange term in Oslo", "- 2022 | GPA 4.0 that term", "- 2022"]],
    ["May 2024", ["- Mar 2024 | Hackathon winner"]],
    ["05/2024", ["- 03/2024 Hackathon winner", "- Dec 2023 | Alumni award"]],
    ["2024", ["- 2022 | Alumni award", "- Sep 2023, College radio host"]],
  ] as const) {
    for (const bullet of bullets) {
      const review = parse([`Education\nNorthlake University\nBachelor of Science | ${stated}\n${bullet}`]);
      assert.equal(review.fields.graduationYear, 2024, bullet);
      assert.deepEqual(review.evidence.graduationYear, [2]);
      assert.equal(review.education.endDate, undefined, bullet);
    }
  }
  const wrapped = parse(["Education\nNorthlake University | Sep 2022\n– May 2026"]);
  assert.equal(wrapped.fields.graduationYear, 2026);
  assert.deepEqual(wrapped.evidence.graduationYear, [1, 2]);
});

// A row can wrap between its dates, which leaves whatever stood beside them after the end date.
test("a range that wraps keeps its end date whatever follows it", () => {
  const starts = ["2020", "2023", "09/2020", "Jan 2024", "May 2023"];
  for (const month of ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]) starts.push(`${month} 2020`);
  const rows = [
    "", " | Waterloo, Canada", " | Toronto, Ontario", " | Boston, MA", " Toronto, Ontario", ", Toronto, Ontario", " | Computer Science",
    " | Dean's list", " | GPA 3.7", " | Cumulative GPA: 3.7/4.0", " GPA 3.7", ", 3.7 GPA", " 3.7 GPA", " | Average 88%", " | Magna cum laude",
    " (First Class Honours)", " | Pine University", " | University of Westbridge | GPA 3.7", " | Expected",
  ];
  for (const start of starts) {
    for (const [end, year] of [["2024", 2024], ["May 2024", 2024], ["05/2024", 2024], ["Present", undefined]] as const) {
      for (const row of rows) {
        for (const dash of ["-", "–"]) {
          const line = `${start}\n${dash} ${end}${row}`;
          const review = parse([`Education\nPine University\nBachelor of Science | ${line}`]);
          assert.deepEqual([review.education.startDate, review.education.endDate], [start, end], line);
          assert.equal(review.fields.graduationYear, year, line);
          if (year) assert.deepEqual(review.evidence.graduationYear, [2, 3], line);
        }
      }
    }
  }
  for (const text of [
    "(2020\n– 2024) | Waterloo, Canada", "(May 2023\n– 2024) | GPA 3.7", "| Expected graduation\n– May 2024 | Waterloo, Canada",
    "| 2025 Scholars | Sep 2020\n– May 2024 | Boston, MA",
  ]) {
    assert.equal(parse([`Education\nPine University\nBachelor of Science ${text}`]).fields.graduationYear, 2024, text);
  }
  for (const degree of ["Bachelor of Science", "BSc Computer Science", "Master's degree"]) {
    const review = parse([`Education\nPine University | 2020\n– 2024 | ${degree} | GPA 3.7`]);
    assert.equal(review.fields.graduationYear, 2024);
    assert.equal(review.fields.degree, degree);
  }
});

test("a school or degree drops the comma or brackets that held its date", () => {
  for (const [line, name] of [
    ["Bachelor of Science, 2027", "Bachelor of Science"],
    ["Bachelor of Science (Expected 2027)", "Bachelor of Science"],
    ["Bachelor of Science (Honours), Sep 2023 – Apr 2027", "Bachelor of Science (Honours)"],
    ["Ph.D., 2027", "Ph.D."],
  ]) {
    const review = parse([`Education\nNorthlake University, Class of 2027\n${line}`]);
    assert.equal(review.fields.school, "Northlake University");
    assert.equal(review.fields.degree, name);
    assert.equal(review.fields.graduationYear, 2027);
  }
  // The same school named twice is one school, so what follows it still counts.
  for (const date of ["Class of 2027", "Class of 2027,", "(Class of 2027)"]) {
    const review = parse([`Education\n${date} Northlake University\nNorthlake University\nBachelor of Science`]);
    assert.equal(review.fields.school, "Northlake University", date);
    assert.equal(review.fields.degree, "Bachelor of Science", date);
  }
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

test("a single wrapped skill cites each half of its name", () => {
  const review = parse(["Skills\nRuby on\nRails"]);
  assert.deepEqual(review.fields.skills, ["Ruby on Rails"]);
  assert.deepEqual(review.evidence.skills, [1, 2]);
});

test("skill categories and acronym rows stay in skills until an inline section heading", () => {
  const review = parse([`Skills
Frameworks & Libraries:
React, Django
Customer Service
REST API
Tools: Git
Hobbies: Chess, climbing
Debate club`]);
  assert.deepEqual(review.fields.skills, ["React", "Django", "Customer Service", "REST API", "Git"]);
  assert.deepEqual(search(review.index, "climbing"), [6]);
  assert.equal(review.lines[7].section, "Hobbies");
});

test("capitalized compound skills stay listed and an oversized group is omitted whole", () => {
  const review = parse([`Skills
POWER BI
MACHINE LEARNING
VISUAL STUDIO CODE
Python (NumPy, pandas, matplotlib, scikit-learn, TensorFlow, PyTorch), SQL
COMMUNITY OUTREACH
Debate club`]);
  assert.deepEqual(review.fields.skills, ["POWER BI", "MACHINE LEARNING", "VISUAL STUDIO CODE", "SQL"]);
});

test("an unclosed bracket does not swallow the rest of the skills", () => {
  const review = parse(["Skills\nPython (advanced\nSQL, Git\nDocker, TypeScript, JavaScript"]);
  assert.deepEqual(review.fields.skills, ["Python (advanced", "SQL", "Git", "Docker", "TypeScript", "JavaScript"]);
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

// A skill that reads like a heading used to end the list and drop itself and every later skill.
test("a skill that reads like a heading stays in the list with every skill after it", () => {
  const lists = [
    ["JavaScript", "HTML & CSS", "Git & GitHub", "React"],
    ["Python", "Data Structures & Algorithms", "Testing & Debugging", "Communication"],
    ["TYPESCRIPT", "REACT NATIVE", "DOCKER"],
    ["SPRING BOOT", "DOCKER", "POSTGRESQL", "REACT NATIVE"],
    ["JavaScript", "REACT NATIVE", "Express", "Git"],
    ["Figma", "User Experience", "Prototyping"],
    ["Communication", "Leadership & Teamwork", "Problem Solving"],
    ["JavaScript", "HTML & CSS", "REACT NATIVE", "Git & GitHub", "User Experience"],
    ["Python", "POWER BI", "Financial modelling"],
    ["Statistics", "MACHINE LEARNING", "Forecasting"],
    ["Jira", "VISUAL STUDIO CODE", "Technical Writing"],
    ["Budgeting", "Managing Projects", "Negotiation"],
    ["SCHEDULING", "SQL", "PUBLIC SPEAKING", "BUDGETING"],
    ["Java", "SPRING BOOT", "Docker"],
    ["Java", "TEST-DRIVEN DEVELOPMENT", "JUnit", "Git"],
    ["Java", "TEST-DRIVEN DEVELOPMENT", "Scrum", "Jira"],
    ["Java", "CI/CD & TESTING", "JUnit", "Git"],
    ["Java", "WEB FRONT-END", "Scrum"],
    ["Java", "R&D MANAGEMENT", "Scrum"],
    ["Java", "GESTIÓN FINANCIERA", "Scrum"],
  ];
  for (const rows of lists) {
    const review = parse([`Skills\n${rows.join("\n")}\nHobbies\nChess\nEducation\nNorthlake University`]);
    assert.deepEqual(review.fields.skills, rows);
    assert.equal(review.fields.school, "Northlake University");
  }
  assert.deepEqual(parse(["SKILLS: DOCKER\nPUBLIC SPEAKING\nBUDGETING"]).fields.skills, ["DOCKER", "PUBLIC SPEAKING", "BUDGETING"]);
  const slashed = parse(["Skills: Python\nCI/CD PIPELINES\nDocker, Jenkins"]);
  assert.deepEqual(slashed.fields.skills, ["Python", "CI/CD PIPELINES", "Docker", "Jenkins"]);
  for (const list of ["Skills\nWEB DEVELOPMENT\nReact, Remix", "Skills: React, Remix"]) {
    const labels = parse([`${list}\nDATA ANALYSIS\nExcel, Tableau, Looker`]);
    assert.ok((labels.fields.skills as string[] | undefined)?.includes("Looker"), list);
  }
  const columns = parse(["Skills\nJavaScript, TypeScript\nHTML & CSS\nExpress, Koa"]);
  assert.deepEqual(columns.fields.skills, ["JavaScript", "TypeScript", "HTML & CSS", "Express", "Koa"]);
  const groups = parse(["Skills\nFrontend:\nSvelte\nLanguages\nPython, Java\nMarkup Languages: HTML, CSS"]);
  assert.deepEqual(groups.fields.skills, ["Svelte", "Python", "Java", "HTML", "CSS"]);
});

test("a heading with no known name ends the skills when what follows is not more of the list", () => {
  for (const section of [
    "Leadership & Community\nCaptain, Debate Club | 2021 – 2023",
    "Sports & Recreation\nVarsity rowing",
    "COMMUNITY OUTREACH\nFOOD BANK | 2021 – 2023",
    "Languages\nEnglish, French",
    "Certifications & Training\nFirst aid",
  ]) {
    const review = parse([`Skills\nPython, SQL\n${section}`]);
    assert.deepEqual(review.fields.skills, ["Python", "SQL"], section);
    assert.notEqual(review.lines.at(-1)?.section, "Skills");
  }
  // In capitals the heading stands out from the skills, even when the row below it is in capitals too.
  for (const list of [
    "Skills\nPython\nSQL", "Skills\nPython, SQL", "Skills: Python, SQL", "Skills\nSQL\nAWS", "Skills\nPython\nDOCKER\nKAFKA\nREDIS\nSQL",
  ]) {
    const skills = list.split(/Skills:?\s/)[1].split(/, |\n/);
    for (const section of [
      "SPORTS & RECREATION\nCHESS", "STUDENT GOVERNMENT\nCLASS REPRESENTATIVE", "RELEVANT COURSEWORK\nOPERATING SYSTEMS\nLINEAR ALGEBRA",
      "RELEVANT COURSEWORK\nJava, Linear Algebra", "TEST SCORES\nSAT 1500, Java 98", "TEST SCORES\nSAT 1500\nExcel",
    ]) {
      assert.deepEqual(parse([`${list}\n${section}`]).fields.skills, skills, list + section);
    }
  }
  // Where the rows are in capitals or name a technology, a change of layout or case shows the heading.
  for (const [list, section] of [
    ["Skills\nPython, SQL", "RELEVANT COURSEWORK\nJava\nLinear Algebra"],
    ["Skills: Python, SQL", "RELEVANT COURSEWORK\nJava\nLinear Algebra"],
    ["SKILLS\nPYTHON\nSQL", "STUDENT GOVERNMENT\nClass representative"],
    ["SKILLS\nPYTHON, SQL", "SPORTS & RECREATION\nCHESS"],
    ["SKILLS\nPYTHON, SQL", "RELEVANT COURSEWORK\nJAVA, LINEAR ALGEBRA"],
  ]) {
    const skills = parse([`${list}\n${section}`]).fields.skills as string[] | undefined;
    assert.deepEqual(skills?.map((skill) => skill.toUpperCase()), ["PYTHON", "SQL"], list + section);
  }
  for (const section of [
    "AWS CERTIFICATIONS\nCloud Practitioner course 2024",
    "PYTHON PROJECTS\nA field guide for hikers",
    "Python & SQL Projects\nA field guide for hikers",
    "Academic Projects:\nA field guide for hikers",
    "SIDE PROJECTS\nFern | React, SQL",
    "COMMUNITY OUTREACH\nFood bank\nSIDE PROJECTS\nFern | React, SQL",
  ]) {
    for (const list of ["Python, SQL", "Python\nSQL"]) {
      const review = parse([`Skills\n${list}\n${section}`]);
      assert.deepEqual(review.fields.skills, ["Python", "SQL"], section);
    }
  }
});

// Each row used to read every row above it again, which took over ten seconds for a file of this size.
test("a file with thousands of short rows under its skills is read within seconds", () => {
  for (const row of ["R", "ALPHA BRAVO"]) {
    const text = `Skills\n${`${row}\n`.repeat(20_000)}`;
    const start = process.cpuUsage();
    assert.deepEqual(parse([text]).fields.skills, [row]);
    const { user, system } = process.cpuUsage(start);
    assert.ok(user + system < 3_000_000, `${row}: ${(user + system) / 1e6} s of processor time`);
  }
});

type Part = { bold: boolean; text: string };

function wordFile(rows: Part[][], headingStyle: boolean) {
  const paragraphs = rows.map((parts) => {
    const isHeading = headingStyle && parts.every((part) => part.bold);
    const runs = parts.map(({ bold, text }) =>
      `<w:r>${bold && !isHeading ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t>${text.replace(/&/g, "&amp;")}</w:t></w:r>`);
    return `<w:p>${isHeading ? '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' : ""}${runs.join("")}</w:p>`;
  });
  const xml = `<w:document xmlns:w="urn:demo"><w:body>${paragraphs.join("")}</w:body></w:document>`;
  return new File([new Uint8Array(zipSync({ "word/document.xml": strToU8(xml) }))], "spring.docx", { type: docMime });
}

function pdfFile(rows: Part[][]) {
  const lines = rows.map((parts, i) => {
    // Many PDFs set bullets in a symbol font.
    const runs = parts.map(({ bold, text }) => `/${bold ? "B" : "P"} 11 Tf (${text.replace(/•/g, ") Tj /S 11 Tf (\\267) Tj /P 11 Tf (")}) Tj`);
    return `BT 1 0 0 1 72 ${740 - i * 20} Tm ${runs.join(" ")} ET`;
  }).join("\n");
  const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} >>`;
  const fonts = `<< /P ${font("Helvetica")} /B ${font("Helvetica-Bold")} /S ${font("Symbol")} >>`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font ${fonts} >> >>`,
    `<< /Length ${lines.length} >>\nstream\n${lines}\nendstream`,
  ].map((object, i) => `${i + 1} 0 obj\n${object}\nendobj`);
  return new File([`%PDF-1.4\n${objects.join("\n")}\ntrailer << /Root 1 0 R >>\n%%EOF`], "spring.pdf", { type: "application/pdf" });
}

// A star sets a row in bold, or only its label where the row has text after a colon. Each file says the same thing another way.
async function skillsIn(rows: string[]) {
  const parts = rows.map((row) => row.split(/(?<=: )/).map((text) => ({ bold: text.startsWith("*"), text: text.replaceAll("*", "") })));
  const [first, ...others] = await Promise.all(
    [pdfFile(parts), wordFile(parts, true), wordFile(parts, false)].map(async (file) => {
      const { pages, links, marks } = await extract(file);
      const { fields, lines } = parse(pages, links, marks);
      assert.deepEqual(lines.map((line) => line.text), rows.map((row) => row.replaceAll("*", "")));
      assert.equal(fields.school, "Northlake University");
      return fields.skills;
    }),
  );
  for (const other of others) assert.deepEqual(other, first);
  return first;
}
const school = ["*Education", "Northlake University", "Chess club treasurer", "Ran the spring fair"];

// The words alone cannot tell "AZURE TRAINING" from "REACT NATIVE". The type a file sets them in does.
test("a row set like the Skills heading ends the skills, whatever it says", async () => {
  const list = ["Python", "SPRING BOOT", "Teamwork"];
  for (const [heading, row] of [
    ["Coursework", "Data Structures, Algorithms"],
    ["Training", "First aid"],
    ["RELEVANT COURSEWORK", "Python, Statistics"],
    ["AZURE TRAINING", "Cloud Practitioner course"],
    ["Git & Coffee Meetup", "Ran a weekly meetup"],
    ["Open Source", "React, SQL"],
    ["Talks, Panels & Posters (2024)", "Fern | React, SQL"],
  ]) {
    assert.deepEqual(await skillsIn(["*Skills", ...list, `*${heading}`, row, ...school]), list, heading);
  }
  const spoken = ["*Skills", "Svelte", "Koa", "*Languages", "English, French", ...school];
  assert.deepEqual(await skillsIn(spoken), ["Svelte", "Koa"]);
  const inline = ["*Summary", "Builds small tools", "*Skills: Svelte, Koa", "*Open Source", "Fern | React, SQL", ...school];
  assert.deepEqual(await skillsIn(inline), ["Svelte", "Koa"]);
});

test("a skill set like the rest of the list stays, however much it reads like a heading", async () => {
  for (const list of [
    ["Sketching", "ADOBE PHOTOSHOP", "Typography", "SPECIAL PROJECTS"],
    ["MANAGING PROJECTS", "REACT NATIVE", "Negotiation", "STAFF TRAINING", "Budgeting"],
  ]) {
    assert.deepEqual(await skillsIn(["*SKILLS", ...list, "*PATENTS", "Folding chair", ...school]), list);
  }
  const groups = ["*Design:", "Sketching", "Kanban", "*Cloud:", "GOOGLE CLOUD"];
  assert.deepEqual(await skillsIn(["*Skills", ...groups, "*Talks", "Fern", ...school]), ["Sketching", "Kanban", "GOOGLE CLOUD"]);
});

test("labels and bold skills set like the Skills heading stay in the list", async () => {
  const groups = ["*Frontend:", "Svelte, Koa", "*Backend:", "Express, Kanban"];
  const skills = ["Svelte", "Koa", "Express", "Kanban"];
  assert.deepEqual(await skillsIn(["*Skills", ...groups, "*Talks", "Fern", ...school]), skills);
  assert.deepEqual(await skillsIn(["*SKILLS", "Svelte, Koa", "*Backend", "Express, Kanban", "*TALKS", "Fern", ...school]), [
    "Svelte", "Koa", "Backend", "Express", "Kanban",
  ]);
  const more = ["*Skills", "Svelte", "*Skills (continued)", "Koa", "*Tools", "Jira", "*SQL", "Express", "*Talks", "Fern", ...school];
  assert.deepEqual(await skillsIn(more), ["Svelte", "Skills (continued)", "Koa", "Tools", "Jira", "SQL", "Express"]);
  const whole = ["*Skills", "Svelte", "*SPRING BOOT", "Koa", "*React Native", "Express", "*Git, Fly", "Jira", "*Talks", "Fern", ...school];
  assert.deepEqual(await skillsIn(whole), ["Svelte", "SPRING BOOT", "Koa", "React Native", "Express", "Git", "Fly", "Jira"]);
  const labels = ["*Skills", "*Data: Koa", "*Hosting: *Fly, Render", "*Side Projects: React, SQL", "*Talks", "Fern", ...school];
  assert.deepEqual(await skillsIn(labels), ["Koa", "Fly", "Render", "React", "SQL"]);
  const technologies = ["*Skills", "Svelte", "Technologies", "Koa", "*Talks", "Fern", ...school];
  assert.deepEqual(await skillsIn(technologies), ["Svelte", "Koa"]);
});

test("a Skills heading set like the text below it tells nothing about other rows", async () => {
  for (const first of [["*Web: Svelte, Koa"], ["*Web:", "Svelte, Koa"]]) {
    const labels = ["Skills", ...first, "Kanban, Scrum", "*Data: Forecasting", ...school];
    assert.deepEqual(await skillsIn(labels), ["Svelte", "Koa", "Kanban", "Scrum", "Forecasting"]);
  }
  const bold = ["*Skills", "*Svelte", "*Kanban", "Scrum", "Jira", ...school];
  assert.deepEqual(await skillsIn(bold), ["Svelte", "Kanban", "Scrum", "Jira"]);
  const bullets = ["Skills", "Svelte • Koa", "Kanban", "Scrum • Jira", ...school];
  assert.deepEqual(await skillsIn(bullets), ["Svelte", "Koa", "Kanban", "Scrum", "Jira"]);
  // Here the rest of the file is smaller, so the heading does not share the file's usual type.
  const rest = ["Education", "Northlake University", "Chess club treasurer", "Ran the spring fair"].map((row) => [row, "small"]);
  const label = [["Skills", "plain"], ["Web: Svelte", "bold", "plain"], ["Kanban, Scrum", "plain"], ...rest];
  assert.deepEqual(skillsSetAs(label), ["Svelte", "Kanban", "Scrum"]);
});

// Each look after the row's text starts one letter further in, as where small capitals follow a large one.
function skillsSetAs(rows: string[][]) {
  const text = rows.map(([row]) => row).join("\n");
  const marks = rows.flatMap(([row, ...looks]) => looks.map((look, i) => ({ at: text.indexOf(row) + i, look })));
  return parse([text], [], [marks]).fields.skills;
}

test("a heading set like the labels in the list still ends the skills", () => {
  for (const below of [["Class representative", "plain"], ["Treasurer:", "bold"]]) {
    const rows = [
      ["Robin Vale", "bold"], ["Skills", "large"], ["Tools:", "bold"], ["Svelte", "plain"], ["Jira", "plain"],
      ["STUDENT GOVERNMENT", "bold"], below, ["Education", "large"], ["Northlake University", "bold"],
    ];
    assert.deepEqual(skillsSetAs(rows), ["Svelte", "Jira"], below[0]);
  }
});

test("labels that share both sizes of a Skills heading in small capitals stay in the list", () => {
  const small = (text: string) => [text, "large", "small"];
  const rows = [
    small("SKILLS"), small("FRONTEND"), ["Svelte, Koa", "plain"], small("BACKEND"), ["Express, Kanban", "plain"],
    small("EDUCATION"), ["Northlake University", "plain"], ["Chess club treasurer", "plain"],
  ];
  assert.deepEqual(skillsSetAs(rows), ["FRONTEND", "Svelte", "Koa", "BACKEND", "Express", "Kanban"]);
});

test("a known section in the type of the list still ends the skills", async () => {
  const rows = ["*Skills", "Svelte", "Koa", "Volunteer Experience", "Food bank helper", ...school];
  assert.deepEqual(await skillsIn(rows), ["Svelte", "Koa"]);
});

test("a plain row after a Word bullet list of skills is a heading when Skills is plain too", async () => {
  const item = (text: string) => `<w:p><w:pPr><w:numPr/></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`;
  const row = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
  const body = [row("Skills"), item("Svelte"), item("REACT NATIVE"), row("Open Source"), item("Fern"), item("Oak")];
  const xml = `<w:document xmlns:w="urn:demo">${body.join("")}</w:document>`;
  const file = new File([new Uint8Array(zipSync({ "word/document.xml": strToU8(xml) }))], "spring.docx", { type: docMime });
  const { pages, links, marks } = await extract(file);
  assert.deepEqual(parse(pages, links, marks).fields.skills, ["Svelte", "REACT NATIVE"]);
});

test("words that only name a section end the skills in a file that sets every row alike", () => {
  const rows = "Python\nSQL\nTeamwork";
  for (const heading of [
    "Coursework", "Relevant Coursework", "RELEVANT COURSEWORK", "Selected Graduate Courses", "HACKATHONS", "Hackathons",
    "Additional Information", "PROFESSIONAL AFFILIATIONS", "TRAINING", "RESEARCH",
  ]) {
    for (const below of ["Data Structures, Algorithms\nOperating Systems", "Python, Statistics"]) {
      const review = parse([`Skills\n${rows}\n${heading}\n${below}\nEducation\nNorthlake University`]);
      assert.deepEqual(review.fields.skills, ["Python", "SQL", "Teamwork"], heading);
      assert.equal(review.fields.school, "Northlake University");
      const inline = parse([`Skills: Python, SQL\n${heading}\n${below}`]);
      assert.deepEqual(inline.fields.skills, ["Python", "SQL"], heading);
    }
  }
  assert.deepEqual(parse(["Skills: Python, SQL\nCoursework: Statistics"]).fields.skills, ["Python", "SQL"]);
  const groups = parse(["Skills\nLanguages: Python\nCoursework: Statistics\nMethods: Agile"]);
  assert.deepEqual(groups.fields.skills, ["Python", "Statistics", "Agile"]);
  for (const list of [
    ["Mentoring", "Training", "Research"], ["BUDGETING", "TRAINING", "RESEARCH", "MENTORING"], ["Python", "TRAINING"],
    ["Python", "Organizing Hackathons", "Developing Coursework", "Managing Affiliations", "Teaching Online Courses", "Teamwork"],
    ["SQL", "UX", "RESEARCH", "CSS", "HTML"], ["R", "TRAINING", "C++"], ["AWS", "CI/CD", "TRAINING", "RESEARCH", "S3"],
    ["SQL", "EXCEL", "RESEARCH", "WRITING"], ["Java", "SPRING BOOT", "REACT NATIVE", "HTML & CSS", "Git & GitHub", "Teamwork"],
    ["Negotiation", "PUBLIC SPEAKING", "MACHINE LEARNING", "Teamwork"], ["Python", "SPRING BOOT", "Teamwork"],
  ]) {
    const review = parse([`Skills\n${list.join("\n")}\nHobbies\nChess`]);
    assert.deepEqual(review.fields.skills, list);
  }
  for (const list of ["BUDGETING\nSQL", "SQL\nAWS", "BUDGETING, PLANNING"]) {
    const review = parse([`Skills\n${list}\nTRAINING\n${list.includes(",") ? "FIRST AID" : "First aid"}`]);
    assert.deepEqual(review.fields.skills, list.split(/, |\n/));
  }
});

test("a labelled line between skills leaves the skills below it in the list", () => {
  const review = parse(["Skills\nLanguages: Python\nCertifications: First aid\nTools: Git, Jira\nInterests: Chess"]);
  assert.deepEqual(review.fields.skills, ["Python", "Git", "Jira"]);
  for (const after of ["Side Projects\nFern | React, SQL\nA field guide", "Reading\nTools: Table saw", "Other\nFirst aid"]) {
    const ended = parse([`Skills: Python, SQL\nInterests: Chess\n${after}`]);
    assert.deepEqual(ended.fields.skills, ["Python", "SQL"], after);
  }
});

// A labelled line used to open a new section, so the next job or the degree was never read.
test("a labelled line inside a job keeps the jobs around it", () => {
  const jobs = (text: string) => parse([text]).workHistory.map((job) => `${job.position}, ${job.company}`);
  for (const label of [
    "Awards: Employee of the month",
    "Leadership: Team Lead, Debate Club | 2021 – 2022",
    "Skills: React, SQL",
  ]) {
    const rows = ["Experience", "Developer at Kite Works | 2024 – Present", label, "Intern at Walnut Press | 2022 – 2023"];
    const review = parse([rows.join("\n")]);
    assert.deepEqual(jobs(rows.join("\n")), ["Developer, Kite Works", "Intern, Walnut Press"], label);
    assert.equal(review.fields.currentRole, "Developer");
    const stacked = `Experience\nDeveloper\nKite Works\n2024 – Present\n${label}\nIntern\nWalnut Press\n2022 – 2023`;
    assert.deepEqual(jobs(stacked), ["Developer, Kite Works", "Intern, Walnut Press"], label);
  }
  const listed = parse(["Experience\nDeveloper at Kite Works | 2024 – Present\nSkills: React, SQL,\nKanban"]);
  assert.deepEqual(listed.fields.skills, ["React", "SQL", "Kanban"]);
  const first = "Experience\nDeveloper at Kite Works | 2024 – Present\nSkills: React, SQL";
  const wrapped = `${first}\nTechnologies: Go,\nKanban, Scrum,\nTesting & Debugging\nIntern at Walnut Press | 2022 – 2023`;
  assert.deepEqual(parse([wrapped]).fields.skills, ["React", "SQL", "Go", "Kanban", "Scrum", "Testing & Debugging"]);
  assert.deepEqual(jobs(wrapped), ["Developer, Kite Works", "Intern, Walnut Press"]);
  assert.deepEqual(jobs(`${first}\nDesigner, Fern Labs\n2022 – 2023`), ["Developer, Kite Works", "Designer, Fern Labs"]);
});

const jobNames = (rows: string[]) =>
  parse([["Experience", ...rows].join("\n")]).workHistory.map((job) => `${job.position}, ${job.company}, ${job.startDate}`);
const threeJobs = [
  ["Developer", "Kite Works", "2024 – Present"],
  ["Intern", "Walnut Press", "2022 – 2023"],
  ["Designer", "Fern Labs", "2020 – 2021"],
];
const threeNames = ["Developer, Kite Works, 2024", "Intern, Walnut Press, 2022", "Designer, Fern Labs, 2020"];

const orders = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

// With nothing between jobs, a title or employer sits beside two dates and must join only its own.
test("jobs on three lines each keep their own title and employer in every order", () => {
  for (const order of orders) {
    for (const count of [1, 2, 3]) {
      const rows = threeJobs.slice(0, count).flatMap((job) => order.map((i) => job[i]));
      assert.deepEqual(jobNames(rows), threeNames.slice(0, count), rows.join(" / "));
      assert.equal(parse([["Experience", ...rows].join("\n")]).fields.currentRole, "Developer");
    }
  }
});

const twoLines: ((title: string, employer: string, date: string) => string[])[] = [
  (title, employer, date) => [`${title} | ${date}`, employer],
  (title, employer, date) => [`${employer} | ${date}`, title],
  (title, employer, date) => [employer, `${title} | ${date}`],
  (title, employer, date) => [title, `${employer} | ${date}`],
];

test("jobs on two lines keep their title and employer with the date beside either one", () => {
  for (const layout of twoLines) {
    const rows = threeJobs.flatMap(([title, employer, date]) => layout(title, employer, date));
    assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
  }
});

test("a bullet can still date the job above it, or the job below when it holds only the date", () => {
  assert.deepEqual(jobNames(["Developer at Kite Works", "- Full-time, 2024 – Present"]), threeNames.slice(0, 1));
  assert.deepEqual(jobNames(["• 2024 – Present", "Developer at Kite Works"]), threeNames.slice(0, 1));
});

// Beside a mark, a job type or place looks like a description that holds a date of its own.
const besideMark = [
  "• Full-time, {date}", "- {date} | Remote", "- {date} Remote", "• Full time {date}", "- Permanent, full time, {date}", "- {date}, 20 hours per week",
  "• Part time, {date}, 20 hours per week", "• Part time while in school, {date}", "- Full-time {date} Remote", "- {date} on site", "• Full-time ({date}) on site",
  "• Full-time {date} on site", "• Full-time, {date}, on site",
];
const markDate = (job: string[], form: string) => [job[0], job[1], form.replace("{date}", job[2])];

test("jobs on three lines each keep their own title and employer when the date line is marked", () => {
  for (const form of ["• {date}", ...besideMark]) {
    for (const order of orders) {
      const rows = threeJobs.flatMap((job) => order.map((i) => markDate(job, form)[i]));
      for (const count of [1, 2, 3]) {
        assert.deepEqual(jobNames(rows.slice(0, count * 3)), threeNames.slice(0, count), rows.join(" / "));
      }
      assert.equal(parse([["Experience", ...rows].join("\n")]).fields.currentRole, "Developer");
    }
    const trailed = threeJobs.flatMap(([title, employer, date]) => [employer, title, form.replace("{date}", date)]);
    assert.deepEqual(jobNames([...trailed, "Volunteer work"]), threeNames, form);
  }
});

test("a marked date line with a place beside it dates the job on the line below", () => {
  const rows = threeJobs.map(([title, employer, date]) => [`- ${date} | Remote`, `${title} at ${employer}`]);
  assert.deepEqual(jobNames(rows[0]), threeNames.slice(0, 1));
  assert.deepEqual(jobNames(rows.flatMap((job) => [...job, "• Ran the 2018 – 2019 migration"])), threeNames);
});

test("a date line marked only on a later job still dates that job", () => {
  const rows = threeJobs.flatMap(([title, employer, date], i) => [title, i ? `- ${date} | Remote` : date, employer]);
  assert.deepEqual(jobNames(rows), threeNames);
});

test("a date above the title keeps its job when a bullet wraps or holds a date of its own", () => {
  const wrapped = ["• Built a billing service with the", "lead designer on call"];
  const dated = ["• Ran the 2019 – 2020 migration"];
  const named = "lead designer at Bay Studio";
  const both = [
    "• Coordinated the 2024 – 2025 rollout with the", "• Coordinated the rollout (2024 – 2025) with the",
    "• Led the rollout, 2024 – 2025, with the", "• Worked with the 2024 – 2025",
  ];
  for (const bullet of both.map((line) => [line, named])) {
    for (const form of ["{date}", "- {date} | Remote"]) {
      const jobs = threeJobs.map((job) => markDate(job, form));
      assert.deepEqual(jobNames(jobs.flatMap(([title, employer, date]) => [date, `${title} at ${employer}`, ...bullet])), threeNames);
    }
  }
  for (const bullet of [wrapped, dated]) {
    const split = threeJobs.flatMap(([title, employer, date]) => [employer, date, title, ...bullet]);
    assert.deepEqual(jobNames(split), threeNames);
    const joined = threeJobs.flatMap(([title, employer, date]) => [date, `${title} at ${employer}`, ...bullet]);
    assert.deepEqual(jobNames(joined), threeNames);
  }
  for (const bullet of [dated, [both[3], named]]) {
    const moved = ["2024 – Present", "Developer at Kite Works", ...bullet, "Intern at Walnut Press", "2022 – 2023"];
    assert.deepEqual(jobNames(moved), threeNames.slice(0, 2));
  }
});

test("a wrapped description that names a title and employer leaves the jobs around it whole", () => {
  const dated = "• Coordinated the 2024 – 2025 rollout with the";
  const named = ["lead designer at Bay Studio", "Lead Designer at Bay Studio"];
  for (const wrapped of [...named.map((line) => [dated, line]), ["• Coordinated the rollout with the", named[0]]]) {
    for (const form of ["{date}", "• Full-time, {date}"]) {
      for (const order of orders) {
        const rows = threeJobs.flatMap((job) => [...order.map((i) => markDate(job, form)[i]), ...wrapped]);
        assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
      }
    }
  }
  for (const layout of twoLines) {
    for (const line of named) {
      const rows = threeJobs.flatMap(([title, employer, date]) => [...layout(title, employer, date), dated, line]);
      assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
    }
  }
});

function bindings(history: ReturnType<typeof parse>["workHistory"]) {
  return history.map(({ position, company, startDate, endDate }) => [position, company, `${startDate} – ${endDate}`]);
}

test("a dated bullet wrapping onto a title and employer does not replace the next job", () => {
  const onSite = ["• Full-time {date} on site", "• Part-time {date} on site", "• Contract {date} from home"];
  const wrap = ["• Worked with the 2018 – 2019", "Lead Designer at Bay Studio"];
  for (const forms of [onSite.map(() => onSite[0]), onSite, ["{date}", "{date}", "{date}"]]) {
    for (const order of orders.filter((order) => order[1] !== 2)) {
      for (const count of [2, 3]) {
        const jobs = threeJobs.slice(0, count);
        const rows = jobs.flatMap((job, n) => [...order.map((i) => markDate(job, forms[n])[i]), ...wrap]);
        const review = parse([["Experience", ...rows].join("\n")]);
        assert.deepEqual(bindings(review.workHistory), jobs, rows.join(" / "));
      }
    }
  }
});

test("a job on one line with its own dates is read below a dated description", () => {
  const migration = "• Ran the 2018 – 2019 migration";
  const oneLine = [" at ", ", "].map((joint) => threeJobs.map(([title, employer, date]) => `${title}${joint}${employer} | ${date}`));
  const [title, employer, date] = threeJobs[2];
  for (const [first, second, third] of oneLine) {
    for (const last of [[third], [`${title} | ${date}`, employer], [title, employer, date], [employer, title, date]]) {
      for (const after of ["• Wrote docs", "Wrote the docs for new staff."]) {
        const rows = [first, migration, second, ...last, after];
        assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
      }
    }
  }
  const small = [oneLine[0][0], migration, "intern at walnut press | 2022 – 2023"];
  assert.deepEqual(jobNames(small), [threeNames[0], "intern, walnut press, 2022"]);
});

test("a job on one line below a dated description keeps the dates on the line under it", () => {
  const rows = threeJobs.flatMap(([title, employer, date]) => [`${title} at ${employer}`, `Full-time | ${date}`]);
  const migration = "• Ran the 2018 – 2019 migration";
  for (const at of [2, 4]) assert.deepEqual(jobNames(rows.toSpliced(at, 0, migration)), threeNames);
});

test("a job in small letters below a dated description is read unless it continues the description", () => {
  const small = (bullet: string, ...job: string[]) => jobNames(["2024 – Present", "Developer at Kite Works", bullet, ...job]);
  const own = ["intern at walnut press", "2022 – 2023"];
  const names = [threeNames[0], "intern, walnut press, 2022"];
  assert.deepEqual(small("• ran the 2019 – 2020 migration", ...own), names);
  assert.deepEqual(small("• Ran the migration", ...own), names);
  assert.deepEqual(small("• Full-time, 2022 – 2023", own[0]), names);
  const split = ["developer", "kite works", "2024 – Present", "• Worked with the 2019 – 2020", "lead designer at Bay Studio"];
  assert.deepEqual(jobNames(split), ["developer, kite works, 2024"]);
  const employer = ["lululemon", "Intern", "2022 – 2023"];
  assert.deepEqual(small("• Ran the 2019 – 2020 migration", ...employer), [threeNames[0], "Intern, lululemon, 2022"]);
  assert.deepEqual(jobNames(["• Full-time, 2022 – 2023", own[0]]), names.slice(1));
});

test("jobs all in small letters are read with a marked date line above or below each", () => {
  const small = threeJobs.map(([title, employer, date]) => [`${title} at ${employer}`.toLowerCase(), date]);
  const names = ["developer, kite works, 2024", "intern, walnut press, 2022", "designer, fern labs, 2020"];
  for (const form of besideMark) {
    for (const count of [1, 2, 3]) {
      const pairs = small.slice(0, count).map(([job, date]) => [job, form.replace("{date}", date)]);
      assert.deepEqual(jobNames(pairs.flat()), names.slice(0, count), form);
      assert.deepEqual(jobNames(pairs.flatMap(([job, date]) => [date, job])), names.slice(0, count), form);
    }
  }
});

test("a job in small letters is read between capitalized ones and under date lines worded differently", () => {
  const forms = ["• Full time {date}", "• Part time {date}", "• Summer term {date}"];
  for (const small of [[1], [0, 1, 2]]) {
    for (const wording of [forms, forms.map(() => forms[0])]) {
      const rows = threeJobs.flatMap(([title, employer, date], n) => {
        const job = `${title} at ${employer}`;
        return [wording[n].replace("{date}", date), small.includes(n) ? job.toLowerCase() : job];
      });
      const names = threeNames.map((name, n) => (small.includes(n) ? name.toLowerCase() : name));
      assert.deepEqual(jobNames(rows), names, rows.join(" / "));
    }
  }
});

test("a job written in small letters beside its dates is no description", () => {
  const job = "Lab assistant at the museum of fern street | 2022 – 2023";
  assert.deepEqual(jobNames([job]), ["Lab assistant, the museum of fern street, 2022"]);
  const around = ["Lab assistant 2022 – 2023 at the museum"];
  assert.deepEqual(jobNames(around), ["Lab assistant, the museum, 2022"]);
  assert.deepEqual(jobNames([...threeJobs[0], ...around]), [threeNames[0], "Lab assistant, the museum, 2022"]);
});

test("a job without dates of its own is not given those of a description", () => {
  const undated = ["Cook at Oak Street", "• Ran the 2019 – 2020 migration"];
  const unknownLast = ["Kite Works", "2024 – Present", "Developer", "Walnut Press", "2022 – 2023", "Barista"];
  assert.deepEqual(jobNames([...undated, ...unknownLast]), [threeNames[0], "Barista, Walnut Press, 2022"]);
});

test("a short bullet that ends in a date never gives it to the job below", () => {
  for (const form of ["{date}", "• Full-time, {date}"]) {
    const jobs = threeJobs.map((job) => markDate(job, form));
    for (const award of ["• Dean's List, 2018 – 2019", "• Ran the 2017 – 2018 migration", "• Moved records to the new store, 2018 – 2019"]) {
      const last = jobs.flatMap(([title, employer, date]) => [`${title} at ${employer}`, date, award]);
      const first = jobs.flatMap(([title, employer, date]) => [date, `${title} at ${employer}`, award]);
      for (const rows of [last, first]) assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
    }
  }
});

test("a date line with a place after it keeps its job when a description ends in a date", () => {
  for (const form of ["• Full-time {date} on site", "• Full-time, {date}, on site"]) {
    for (const count of [1, 2, 3]) {
      const rows = threeJobs.slice(0, count).flatMap((job) => {
        const [title, employer, date] = markDate(job, form);
        return [date, `${title} at ${employer}`, "• Dean's List, 2018 – 2019"];
      });
      assert.deepEqual(jobNames(rows), threeNames.slice(0, count), rows.join(" / "));
    }
  }
});

test("a date line with a place after it dates its job in a file with bare date lines too", () => {
  const onSite = "• Full-time {date} on site";
  for (const order of orders) {
    for (const marked of [[0], [1], [2], [0, 1], [1, 2], [0, 2]]) {
      for (const after of [[], ["• Ran the 2018 – 2019 migration"]]) {
        const rows = threeJobs.flatMap((job, n) => [...order.map((i) => markDate(job, marked.includes(n) ? onSite : "{date}")[i]), ...after]);
        assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
      }
    }
  }
});

test("a job beside an unknown title keeps its own dates when one of the date lines has a place after it", () => {
  const onSite = "• Full-time {date} on site";
  for (const order of orders) {
    for (const marked of [[0], [1], [2], [0, 1], [1, 2], [0, 2], [0, 1, 2]]) {
      const expected = [["Barista", ...threeJobs[0].slice(1)], ...threeJobs.slice(1)];
      const jobs = expected.map((job, n) => markDate(job, marked.includes(n) ? onSite : "{date}"));
      for (const count of [2, 3]) {
        const rows = jobs.slice(0, count).flatMap((job) => order.map((i) => job[i]));
        const review = parse([["Experience", ...rows].join("\n")]);
        assert.deepEqual(bindings(review.workHistory), expected.slice(0, count), rows.join(" / "));
        assert.equal(review.fields.currentRole, "Barista", rows.join(" / "));
      }
    }
  }
});

test("a date line above its job is kept over a sentence that ends in a date", () => {
  const forms = ["{date}", "• Full-time {date} on site", "• Part-time {date} on site"];
  const moved = "Moved records to the new store, 2018 – 2019";
  for (const sentence of [moved, `▪ ${moved}`, "• Led the rollout 2018 – 2019", "• Dean's List, 2018 – 2019"]) {
    for (const rowsOf of [
      ([title, employer, date]: string[]) => [date, `${title} at ${employer}`],
      ([title, employer, date]: string[]) => [employer, date, title],
    ]) {
      for (const after of [[1], [0, 1], [1, 2], [0, 1, 2]]) {
        for (const count of [2, 3]) {
          const jobs = threeJobs.slice(0, count);
          const rows = jobs.flatMap((job, n) => [...rowsOf(markDate(job, forms[n])), ...(after.includes(n) ? [sentence] : [])]);
          const review = parse([["Experience", ...rows].join("\n")]);
          assert.deepEqual(bindings(review.workHistory), jobs, rows.join(" / "));
        }
      }
    }
  }
});

test("a date line keeps the job below it when the title of the last job is not known", () => {
  const jobs = [...threeJobs.slice(0, 2), ["Barista", ...threeJobs[2].slice(1)]];
  for (const form of ["{date}", "• Full time {date}", "• Summer term {date}", "• Full-time {date} on site"]) {
    for (const marked of [[1], [0, 1], [0, 1, 2]]) {
      const rows = jobs.flatMap((job, n) => {
        const [title, employer, date] = markDate(job, marked.includes(n) ? form : "{date}");
        return [date, `${title} at ${employer}`];
      });
      assert.deepEqual(jobNames(rows), [...threeNames.slice(0, 2), "Barista, Fern Labs, 2020"], rows.join(" / "));
    }
  }
});

test("a dated sentence below a job whose title is not known takes no title from the job after it", () => {
  const rows = [["Barista", ...threeJobs[0].slice(1)], ...threeJobs.slice(1)].map(([title, employer, date]) => [title, date, employer]);
  for (const sentence of ["• Ran the 2018 – 2019 Toronto Marathon", "• Ran the 2018 – 2019 migration"]) {
    assert.deepEqual(jobNames(rows.flatMap((row) => [...row, sentence])), ["Barista, Kite Works, 2024", ...threeNames.slice(1)], sentence);
  }
});

test("a bullet read as a title does not change where the jobs after it are read", () => {
  for (const form of ["• Full-time {date} on site", "• Full-time ({date}), on site"]) {
    for (const mark of ["●", "▪"]) {
      const names = jobNames(threeJobs.flatMap((job) => [...markDate(job, form), `${mark} Worked with the lead designer`]));
      assert.deepEqual(names, threeNames, `${mark} ${form}`);
    }
  }
});

test("a date line with a place after it reads like a bare one beside round or square bullets", () => {
  for (const mark of ["▪", "●"]) {
    const undated = [`${mark} Worked with the lead designer`, `${mark} Built a billing service`];
    const dated = [undated[0], `${mark} Moved records to the new store, 2018 – 2019`];
    const read = (form: string, rows: (job: string[]) => string[]) => jobNames(threeJobs.flatMap((job) => rows(markDate(job, form))));
    for (const form of ["{date}", "• Full-time {date} on site"]) {
      for (const order of orders) assert.deepEqual(read(form, (job) => [...order.map((i) => job[i]), ...undated]), threeNames, form);
      assert.deepEqual(read(form, ([title, employer, date]) => [date, `${title} at ${employer}`, ...undated]), threeNames, form);
      assert.deepEqual(read(form, ([title, employer, date]) => [date, title, employer, ...dated]), threeNames, form);
      const rows = threeJobs.flatMap(([title, employer, date]) => [title, form.replace("{date}", date), employer, ...dated]);
      const review = parse([["Experience", ...rows].join("\n")]);
      // A pair of bullets can itself read as a job. Check every binding that uses any part of a real header.
      const headers = review.workHistory.filter((job) => job.evidence.some((id) => !dated.includes(review.lines[id].text)));
      assert.deepEqual(bindings(headers), threeJobs, rows.join(" / "));
    }
  }
});

test("a dated description line never gives its dates to the job below it or takes the title above it", () => {
  for (const line of [
    ["▪ Moved records to the new store, 2018 – 2019"],
    ["● Ran the 2018 – 2019 migration"],
    ["• Moved every record to the", "new store, 2018 – 2019"],
    ["Moved records to the new store, 2018 – 2019"],
  ]) {
    const joined = threeJobs.flatMap(([title, employer, date]) => [date, `${title} at ${employer}`, ...line]);
    assert.deepEqual(jobNames(joined), threeNames, line.join(" / "));
    const split = threeJobs.flatMap(([title, employer, date]) => [employer, date, title, ...line]);
    assert.deepEqual(jobNames(["Selected roles", ...split]), threeNames, line.join(" / "));
  }
  const marked = threeJobs.map(([title, employer, date]) => `● ${title} at ${employer} | ${date}`);
  assert.equal(jobNames(marked).length, 3);
});

test("a marked line between a job and the date below it does not part them", () => {
  assert.deepEqual(jobNames(["Developer at Kite Works", "• Toronto", "2024 – Present"]), threeNames.slice(0, 1));
});

test("a first job that shows no layout, or another one, leaves the jobs below it whole", () => {
  const above = threeJobs.flatMap(([title, employer, date]) => [employer, date, title]);
  assert.deepEqual(jobNames(["Selected roles", ...above]), threeNames);
  for (const order of orders) {
    const below = threeJobs.slice(1).flatMap((job) => order.map((i) => job[i]));
    assert.deepEqual(jobNames(["Developer at Kite Works | 2024 – Present", ...below]), threeNames, below.join(" / "));
  }
  for (const date of ["2024 – Present", "• Full-time, 2024 – Present"]) {
    const rows = [date, "Developer at Kite Works", "Intern", "Walnut Press", "2022 – 2023"];
    assert.deepEqual(jobNames(rows), threeNames.slice(0, 2), date);
  }
  const split = [threeJobs[0], threeJobs[1]].flatMap(([title, employer, date]) => [date, `${title} at ${employer}`]);
  assert.deepEqual(jobNames([...split, ...threeJobs[2]]), threeNames);
  const unknownLast = ["Walnut Press", "2022 – 2023", "Intern", "Fern Labs", "2020 – 2021", "Barista"];
  assert.deepEqual(jobNames(["Developer at Kite Works | 2024 – Present", ...unknownLast]), [
    ...threeNames.slice(0, 2), "Barista, Fern Labs, 2020",
  ]);
});

test("a line after the last job or an unknown title takes nothing from the job beside it", () => {
  const rows = threeJobs.flatMap(([title, employer, date]) => [employer, title, date]);
  assert.deepEqual(jobNames([...rows, "Volunteer work"]), threeNames);
  for (const form of ["{date}", "• Full-time, {date}"]) {
    for (const order of orders) {
      for (const unknown of [0, 1, 2]) {
        const jobs = threeJobs.map((job, i) => i === unknown ? ["Barista", ...job.slice(1)] : job);
        const own = jobs.map((job) => order.map((i) => markDate(job, form)[i]));
        for (const some of [own, own.slice(0, 2), own.slice(1)]) {
          const expected = jobs.filter((_, i) => some.includes(own[i]));
          const review = parse([["Experience", ...some.flat()].join("\n")]);
          assert.deepEqual(bindings(review.workHistory), expected, some.flat().join(" / "));
        }
      }
    }
  }
});

test("a description beside an unknown title takes nothing from the jobs around it", () => {
  const runOn = ["• Coordinated the rollout (2018 – 2019) with the team", "• Led the rollout, 2018 – 2019, with the team", "• Ran the 2018 – 2019 migration"];
  const named = "lead designer at Bay Studio";
  const other = [["• Dean's List, 2018 – 2019"], ["• Worked with the", named], ["● Worked with the", named], ["• Coordinated the 2024 – 2025 rollout with the", named]];
  // Right above a job's own title or employer, only words that run on past the dates set a description apart.
  const cases = [
    ...runOn.map((line) => ({ description: [line], places: orders })),
    ...other.map((description) => ({ description, places: orders.slice(0, 2) })),
    { description: ["• Coordinated the 2024 – 2025 rollout with the", "Lead Designer at Bay Studio"], places: orders.filter((order) => order[1] !== 2) },
  ];
  for (const { description, places } of cases) {
    for (const form of ["{date}", "• Full-time, {date}", "• Full-time {date} Remote", "- {date}, part time from home"]) {
      for (const order of places) {
        for (const unknown of [0, 1, 2]) {
          const jobs = threeJobs.map((job, i) => markDate(i === unknown ? ["Barista", ...job.slice(1)] : job, form));
          const rows = jobs.flatMap((job) => [...order.map((i) => job[i]), ...description]);
          const expected = threeNames.map((name, i) => i === unknown ? name.replace(/^[^,]+/, "Barista") : name);
          assert.deepEqual(jobNames(rows), expected, rows.join(" / "));
        }
      }
    }
  }
});

// Three jobs, each written from its title, employer, dates and place in the file.
const written = (layout: (title: string, employer: string, date: string, i: number) => string[]) =>
  threeJobs.flatMap(([title, employer, date], i) => layout(title, employer, date, i));
const placesInFull = ["Toronto, Ontario, Canada", "Greater Toronto Area", "Bengaluru, Karnataka, India"];

test("the length beside or under a job's dates is never its employer", () => {
  for (const length of [
    "(1 year 3 months)", "(8 months)", "(less than a year)", "(12 weeks)", "(2 yrs, 1 mo.)", "· 1 yr 3 mos", ", 1 year and 3 months",
  ]) {
    for (const order of orders) {
      const beside = threeJobs.flatMap(([title, employer, date]) => order.map((i) => [title, employer, date + " " + length][i]));
      assert.deepEqual(jobNames(beside), threeNames, beside.join(" / "));
    }
    assert.deepEqual(jobNames(written((title, employer, date) => [`${title} at ${employer} | ${date} ${length}`])), threeNames, length);
    const under = written((title, employer, date) => [employer, title, date, length.replace(/^[·,] /, "")]);
    assert.deepEqual(jobNames(under), threeNames, length);
  }
  const linkedin = written((title, employer, date, i) => [employer, title, `${date} (1 year 3 months)`, placesInFull[i]]);
  assert.deepEqual(jobNames([...linkedin, "Page 1 of 2"]), threeNames);
  assert.deepEqual(jobNames(["Kite Works", "1 year 3 months", "Developer", "2024 – Present (8 months)"]), threeNames.slice(0, 1));
  assert.deepEqual(jobNames(["- 2024 – Present (8 months)", "Developer", "Kite Works"]), threeNames.slice(0, 1));
  assert.deepEqual(jobNames(["Developer", "52 Weeks Bakery", "2024 – Present"]), ["Developer, 52 Weeks Bakery, 2024"]);
});

test("brackets around a job's dates leave nothing in its employer", () => {
  assert.deepEqual(jobNames(written((title, employer, date) => [`${title} at ${employer} (${date})`])), threeNames);
  assert.deepEqual(jobNames(written((title, employer, date) => [title, employer, `(${date} · 1 year 3 months)`])), threeNames);
});

test("an employer that ends in Inc. or initials is read with its whole name", () => {
  for (const end of [" Inc.", ", Inc.", " Ltd.", " Ltée.", " Co.", " Corp.", ", LLC", ", LP", " S.A.", " & Bros."]) {
    const names = threeNames.map((name) => name.replace(/, (\d+)$/, `${end}, $1`));
    for (const order of orders) {
      const rows = threeJobs.flatMap(([title, employer, date]) => order.map((i) => [title, employer + end, date][i]));
      assert.deepEqual(jobNames(rows), names, rows.join(" / "));
    }
    assert.deepEqual(jobNames(written((title, employer, date) => [`${title}, ${employer}${end} | ${date}`])), names, end);
  }
  assert.deepEqual(jobNames(["Developer", "Built billing tools.", "2024 – Present"]), []);
});

test("an employer loses the place after it", () => {
  for (const place of [
    "Toronto, ON", "Vancouver, B.C.", "Toronto, Ontario", "Montréal, Québec, Canada", "Toronto, ON, Canada", "New York, NY",
    "Austin, Texas, United States", "Austin, Texas, U.S.A.", "San Francisco, CA, USA", "Toronto, ON, CA", "London, England, UK",
    "Greater Toronto Area", "Toronto, ON (Hybrid)",
  ]) {
    for (const order of orders) {
      const rows = threeJobs.flatMap(([title, employer, date]) => order.map((i) => [title, `${employer}, ${place}`, date][i]));
      assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
    }
    const joined = written((title, employer, date) => [`${title}, ${employer}, ${place} | ${date}`]);
    assert.deepEqual(jobNames(joined), threeNames, place);
    assert.deepEqual(jobNames(written((title, employer, date) => [`${title} at ${employer}, ${place}, ${date}`])), threeNames, place);
  }
  const unsplit = jobNames(["Developer, Kite Works Inc., Ontario | 2024 – Present"]);
  assert.deepEqual(unsplit, ["Developer, Kite Works Inc., 2024"]);
  const incorporated = ["Developer", "Kite Works, Inc., Toronto, ON", "2024 – Present", "Intern", "Walnut Press Ltd., Canada", "2022 – 2023"];
  assert.deepEqual(jobNames(incorporated), ["Developer, Kite Works, Inc., 2024", "Intern, Walnut Press Ltd., 2022"]);
  const review = parse(["Experience\nDeveloper - Kite Works, Toronto, ON | 2024 – Present"]);
  assert.equal(review.workHistory[0].company, "Kite Works");
  assert.equal(review.workHistory[0].location, "Toronto, ON");
});

test("a place on its own line is never an employer and never parts a job", () => {
  for (const place of [
    "Toronto, ON", "Vancouver, B.C.", "Toronto, Ontario", "Montréal, Québec, Canada", "New York, New York", "Washington, D.C.",
    "Bengaluru, Karnataka, India", "Berlin, Germany", "Singapore", "Hong Kong SAR", "Greater Toronto Area", "Toronto, Canada Area",
    "Toronto, ON, CA", "Remote", "Toronto, ON (Hybrid)", "Los Angeles, C.A.",
    "Adelaide, S.A.", "Cape Town, S.A",
  ]) {
    for (const layout of [
      (title: string, employer: string, date: string) => [employer, place, title, date],
      (title: string, employer: string, date: string) => [employer, title, place, date],
      (title: string, employer: string, date: string) => [employer, title, date, place],
      (title: string, employer: string, date: string) => [title, employer, place, date],
      (title: string, employer: string, date: string) => [title, employer, date, place],
      (title: string, employer: string, date: string) => [title, date, employer, place],
      (title: string, employer: string, date: string) => [date, place, title, employer],
      (title: string, employer: string, date: string) => [`${title} at ${employer}`, place, date],
      (title: string, employer: string, date: string) => [`${employer} | ${place}`, title, date],
      (title: string, employer: string, date: string) => [employer, title, `${date} | ${place}`],
      (title: string, employer: string, date: string) => [employer, title, `${date}, ${place}`],
    ]) assert.deepEqual(jobNames(written(layout)), threeNames, layout("", "", "").join(" / "));
  }
});

test("a place between a job's lines never replaces the employer on the other side", () => {
  const layouts: ((title: string, employer: string, date: string, place: string) => string[])[] = [
    (title, employer, date, place) => [title, `${date} | ${place}`, employer],
    (title, employer, date, place) => [title, `${place}, ${date}`, employer],
    (title, employer, date, place) => [title, date, place, employer],
    (title, employer, date, place) => [title, place, date, employer],
    (title, employer, date, place) => [`${title} | ${place}`, date, employer],
    (title, employer, date, place) => [employer, `${date} | ${place}`, title],
  ];
  const same = [
    "Toronto, Ontario, Canada", "Toronto, Ontario", "Ontario, Canada", "Atlanta, Georgia", "Greater Toronto Area",
    "San Francisco Bay Area, United States", "Singapore", "Toronto, Ontario (Hybrid)", "Toronto, ON",
  ].map((place) => [place, place, place]);
  const mixed = [["Toronto, Ontario, Canada", "San Francisco Bay Area", "Berlin, Germany"], ["Pune, India", ...placesInFull.slice(1)]];
  for (const places of [...same, ...mixed]) for (const length of ["", " (1 year)"]) for (const below of [[], ["• Built a billing service"]]) {
    for (const layout of layouts) {
      const rows = written((title, employer, date, i) => [...layout(title, employer, date + length, places[i]), ...below]);
      assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
    }
  }
});

test("a province after the employer leaves it the employer above a line of a description", () => {
  const lines = ["React, TypeScript, Node", "Built billing tools for shops", "Worked with the lead at Oak Inc.", "Pune, India"];
  for (const place of ["Ontario", "Ontario, Canada", "California, United States"]) for (const line of lines) {
    for (const rows of [
      written((title, employer, date) => [title, `${employer}, ${place}`, date, line]),
      written((title, employer, date) => [`${employer}, ${place}`, title, date, line]),
    ]) assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
  }
  const wrapped = ["• Worked on billing with the", "wider team"];
  const rows = written((title, employer, date) => [title, date, `${employer}, Ontario`, ...wrapped]);
  assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
  // "Oak & Ash" cannot be a city, so this file mixes an employer that is clear with two that are not.
  const clearFirst = rows.map((row) => row.replace("Kite Works", "Oak & Ash"));
  assert.deepEqual(jobNames(clearFirst), ["Developer, Oak & Ash, 2024", ...threeNames.slice(1)]);
});

test("a first job without an employer never takes the next one's from past its place", () => {
  const later = [["Kite Works", "Intern", "2022 – 2023", "Montreal, QC"], ["Walnut Press", "Designer", "2020 – 2021", "Waterloo, ON"]];
  const names = ["Intern, Kite Works, 2022", "Designer, Walnut Press, 2020"];
  for (const above of [[], ["Siemens, A.G."]]) for (const length of ["", " (1 year)"]) for (const count of [1, 2]) {
    const jobs = [[...above, "Developer", "2024 – Present", "Toronto, ON"], ...later.slice(0, count)];
    const rows = jobs.flat().map((row) => (/^20/.test(row) ? row + length : row));
    assert.deepEqual(jobNames(rows), names.slice(0, count), rows.join(" / "));
    const marked = rows.map((row) => (/^20/.test(row) ? `- ${row}` : row));
    assert.deepEqual(jobNames(marked), names.slice(0, count), marked.join(" / "));
  }
  const first = ["Developer", "2024 – Present"];
  assert.deepEqual(jobNames([...first, ...later.flat()]), names);
  const [second, [employer, title, date, place]] = later;
  assert.deepEqual(jobNames([...first, ...second, employer, place, title, date, place]), names);
  // A line after the last date shows that every employer stands below its place, whether or not it can be read.
  const below = written((title, employer, date) => [title, date, "Toronto, ON", employer]);
  assert.deepEqual(jobNames([...below.slice(0, -1), "Yahoo!"]), threeNames.slice(0, 2));
  assert.deepEqual(jobNames(["Barista", ...below.slice(1)]), threeNames.slice(1));
  // So does an employer right under its date.
  const beside = written((title, employer, date, i) => [title, date, ...(i < 2 ? [employer] : []), "Toronto, ON"]);
  assert.deepEqual(jobNames(beside), threeNames.slice(0, 2));
  // A dated bullet after the last employer does not hide that line.
  for (const layout of [
    (title: string, employer: string, date: string) => [date, title, employer],
    (title: string, employer: string, date: string) => [title, date, "Toronto, ON", employer],
  ]) {
    const listed = written((title, employer, date) => [...layout(title, employer, date), "• Dean's List, 2018 – 2019"]);
    assert.deepEqual(jobNames(listed), threeNames, listed.join(" / "));
  }
});

test("a title loses the place after it, and the job keeps its employer", () => {
  for (const place of ["Toronto, ON", "Toronto, Ontario, Canada", "Berlin, Germany", "Canada", "Greater Toronto Area"]) {
    assert.deepEqual(jobNames(written((title, employer, date) => [`${title}, ${place}`, employer, date])), threeNames, place);
    assert.deepEqual(jobNames(written((title, employer, date) => [employer, `${title} | ${place}`, date])), threeNames, place);
  }
});

// "Kite Works, Canada" reads like "Toronto, Canada", so the lines around it decide.
test("a name before a country is an employer where the job has no other", () => {
  for (const country of ["Canada", "India", "Toronto, Canada", "Ontario"]) {
    for (const order of orders) {
      const rows = threeJobs.flatMap(([title, employer, date]) => order.map((i) => [title, `${employer}, ${country}`, date][i]));
      assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
    }
    const described = written((title, employer, date) => [title, `${employer}, ${country}`, date, "Built billing tools for shops"]);
    assert.deepEqual(jobNames(described), threeNames, country);
  }
  for (const country of ["Canada", "Toronto, Canada"]) {
    assert.deepEqual(jobNames(written((title, employer, date) => [`${title}, ${employer}, ${country} | ${date}`])), threeNames);
  }
  const mixed = ["Developer", "Kite Works", "2024 – Present", "Intern", "Walnut Press, Canada", "2022 – 2023"];
  assert.deepEqual(jobNames(mixed), threeNames.slice(0, 2));
});

test("a name before a country is an employer with a place on a line beside it", () => {
  const places = ["Toronto, Canada", "Pune, India", "Toronto, Ontario"];
  const beside: Record<string, (title: string, employer: string, date: string, place: string) => string[]> = {
    "title, employer, date, place": (title, employer, date, place) => [title, employer, date, place],
    "employer, title, date, place": (title, employer, date, place) => [employer, title, date, place],
    "title, employer, place, date": (title, employer, date, place) => [title, employer, place, date],
    "employer, title, place, date": (title, employer, date, place) => [employer, title, place, date],
    "employer, place, title, date": (title, employer, date, place) => [employer, place, title, date],
    "title, date, employer, place": (title, employer, date, place) => [title, date, employer, place],
    "title | date, employer, place": (title, employer, date, place) => [`${title} | ${date}`, employer, place],
    "employer | date, title, place": (title, employer, date, place) => [`${employer} | ${date}`, title, place],
    "title at employer | date, place": (title, employer, date, place) => [`${title} at ${employer} | ${date}`, place],
  };
  for (const [name, layout] of Object.entries(beside)) {
    for (const count of [1, 2, 3]) {
      const rows = written((title, employer, date, i) => layout(title, `${employer}, Canada`, date, places[i]));
      const size = rows.length / 3;
      assert.deepEqual(jobNames(rows.slice(0, count * size)), threeNames.slice(0, count), `${name}: ${count}`);
    }
  }
  const once = written((title, employer, date, i) => [title, `${employer}, Canada`, date, ...(i === 1 ? ["Pune, India"] : [])]);
  assert.deepEqual(jobNames(once), threeNames);
});

test("a job with an unknown title keeps its employer out of the jobs around it", () => {
  const [developer, intern] = threeNames;
  const around: [string[], string[]][] = [
    [["Developer", "Kite Works, Canada", "2024 – Present", "Barista", "Fern Cafe, Canada", "2019 – 2020"], [developer]],
    [["Barista", "Fern Cafe, Canada", "2024 – Present", "Intern", "Walnut Press, Canada", "2022 – 2023"], [intern]],
    [["Kite Works, Canada", "2024 – Present", "Developer", "Fern Cafe, Canada", "2019 – 2020", "Barista"], [developer]],
    [["Fern Cafe, Pune, India", "Barista | 2024 – Present", "Walnut Press, Canada", "Intern | 2022 – 2023"], [intern]],
    [["Developer at Kite Works, Pune, India | 2024 – Present", "Barista at Fern Cafe, Canada | 2019 – 2020"], [developer]],
    [["Northlake University, Canada", "Barista | 2024 – Present", "Walnut Press, Canada", "Intern | 2022 – 2023"], [intern]],
    [["Northlake University, Canada | 2024 – Present", "Barista", "Walnut Press, Canada | 2022 – 2023", "Intern"], [intern]],
    [["Developer", "Kite Works, Canada", "2024 – Present", "Barista", "Kite Works, Canada", "2019 – 2020"], [developer]],
  ];
  for (const [rows, names] of around) assert.deepEqual(jobNames(rows), names, rows.join(" / "));
});

test("a wrapped line that ends in a place leaves every job its employer", () => {
  for (const place of ["", ", Canada", ", Pune, India"]) {
    for (const end of ["team in Toronto, Ontario", "partners in Pune, India.", "Toronto, Canada"]) {
      const rows = written((title, employer, date) => [title, employer + place, date, "• Opened the new office with our", end]);
      assert.deepEqual(jobNames(rows), threeNames, `${place} / ${end}`);
      assert.deepEqual(jobNames(rows.slice(0, 5)), threeNames.slice(0, 1), `${place} / ${end}`);
    }
  }
});

test("neither line of a wrapped description that names a job is part of a job beside it", () => {
  const wraps = [
    ["• Coordinated the 2024 – 2025 rollout with the", "Lead Designer at Bay Studio"],
    ["• Worked with the 2024 – 2025", "lead designer at Bay Studio"],
    ["• Coordinated the 2024 – 2025 rollout with the", "lead designer, Bay Studio, Canada"],
  ];
  const files = [
    threeJobs.flatMap(([title, employer, date], i) => [date, `${title} at ${employer}`, ...wraps[i]]),
    threeJobs.flatMap(([title, employer, date], i) => [`${employer} | ${date}`, title, ...wraps[2 - (i % 2)]]),
  ];
  for (const rows of files) assert.deepEqual(jobNames(rows), threeNames, rows.join(" / "));
});

test("a line below the job never replaces an employer that a place follows", () => {
  const first = threeNames.slice(0, 1);
  const [skills, prose, role] = ["Python, SQL", "Built billing tools for shops", "Worked with the lead at Oak Inc."];
  for (const employer of ["Kite Works, Canada", "Kite Works, Pune, India"]) {
    for (const [rows, lines] of [
      [["2024 – Present", "Developer", employer], [skills, prose, role]],
      [["Developer | 2024 – Present", employer], [skills, prose, role]],
      [["Developer", `${employer} | 2024 – Present`], [skills, prose]],
      [[employer, "Developer | 2024 – Present"], [skills, prose]],
      [["2024 – Present", employer, "Developer"], [prose, role]],
      [[`Developer, ${employer} | 2024 – Present`], [prose, role]],
    ]) for (const line of lines) assert.deepEqual(jobNames([...rows, line]), first, [...rows, line].join(" / "));
  }
  const school = ["2024 – Present", "Northlake University, Pune, India", "Developer", "Python, SQL"];
  assert.deepEqual(jobNames(school), ["Developer, Northlake University, 2024"]);
});

test("a name that could be a city and one that could not are read in the same resume", () => {
  const place = ["Developer | 2024 – Present", "Kite Works", "Toronto, Ontario", "Intern | 2022 – 2023", "Walnut Press", "Toronto, Canada"];
  assert.deepEqual(jobNames(place), threeNames.slice(0, 2));
  const names = ["Kite Works, Canada", "Developer | 2024 – Present", "Walnut & Ash, Canada", "Intern | 2022 – 2023"];
  assert.deepEqual(jobNames(names), ["Developer, Kite Works, 2024", "Intern, Walnut & Ash, 2022"]);
  const between = written((title, employer, date) => [`${title} | ${date}`, "Toronto, ON", employer, "Pune, India"]);
  assert.deepEqual(jobNames(between), threeNames);
});

test("a place above the title is not the employer below it", () => {
  for (const employer of ["Kite Works", "Kite & Ash, Canada", "EY", "UN", "United Nations", "European Union"]) {
    const rows = ["Toronto, Canada", "Developer", employer, "2024 – Present"];
    assert.deepEqual(jobNames(rows), [`Developer, ${employer.split(",")[0]}, 2024`]);
  }
});

test("a name after \"at\" is the employer whatever line sits beside the job", () => {
  for (const employer of ["Kite Works, Canada", "Kite Works, Pune, India"]) {
    const first = threeNames.slice(0, 1);
    assert.deepEqual(jobNames([`Developer at ${employer} | 2024 – Present`, "React, TypeScript, Node"]), first);
    assert.deepEqual(jobNames(["Selected roles", "2024 – Present", `Developer @ ${employer}`]), first);
  }
});

test("an employer that ends in initials after a comma is not lost to a place", () => {
  for (const employer of ["Skyline Motors, S.A.", "Birch Bank, N.A.", "Global Plastics, B.V.", "First Valley, L.P."]) {
    const name = [`Developer, ${employer}, 2024`];
    for (const rows of [
      [`Developer at ${employer} | 2024 – Present`], [`Developer @ ${employer}`, "2024 – Present"],
      [`${employer} | Developer | 2024 – Present`], [`Developer | ${employer}`, "2024 – Present"],
      ["Developer", `${employer}, Canada`, "2024 – Present"], [`${employer}, Canada`, "Developer", "2024 – Present"],
      [`Developer at ${employer}, Toronto, ON | 2024 – Present`], [employer + ", ON", "Developer", "2024 – Present"],
      [`Developer at ${employer} | 2024 – Present`, "Python, SQL"], [`Developer | ${employer}`, "2024 – Present", "Python, SQL"],
      [`Developer at ${employer}`, "2024 – Present", "Built billing tools for shops"],
      ["Developer", employer, "2024 – Present"], [employer, "Developer", "2024 – Present"], [`Developer at ${employer}`, "Toronto, Canada", "2024 – Present"],
    ]) assert.deepEqual(jobNames(rows), name, rows.join(" / "));
    const beside = ["2024 – Present", `Developer, ${employer}`, "Intern | Walnut Press", "2022 – 2023"];
    assert.deepEqual(jobNames(beside), [...name, threeNames[1]], beside.join(" / "));
  }
  const capital = written((title, employer, date) => [title, date, employer, "Washington, D.C."]);
  assert.deepEqual(jobNames(["Selected roles", ...capital]), threeNames);
  const university = ["Developer", "University of British Columbia, B.C.", "2024 – Present"];
  assert.deepEqual(jobNames(university), ["Developer, University of British Columbia, 2024"]);
});

test("a place that ends in initials never replaces the employer on another line of its job", () => {
  const [first, second] = ["Stirling, S.A.", "Adelaide, S.A."];
  const names = ["Developer, Chestnut Works, 2022", "Intern, Maple Systems, 2019"];
  for (const layout of [
    (title: string, place: string, date: string, employer: string) => [title, place, date, employer],
    (title: string, place: string, date: string, employer: string) => [title, `${place} | ${date}`, employer],
    (title: string, place: string, date: string, employer: string) => [title, `${date} | ${place}`, employer],
    (title: string, place: string, date: string, employer: string) => [place, title, date, employer],
    (title: string, place: string, date: string, employer: string) => [place, `${title} | ${date}`, employer],
    (title: string, place: string, date: string, employer: string) => [employer, place, date, title],
    (title: string, place: string, date: string, employer: string) => [employer, `${date} | ${place}`, title],
  ]) {
    const job = layout("Developer", first, "2022 – Present", "Chestnut Works");
    for (const place of [first, second, "Toronto, ON"]) {
      const rows = [...job, ...layout("Intern", place, "2019 – 2021", "Maple Systems")];
      assert.deepEqual(jobNames(rows), names, rows.join(" / "));
    }
    assert.deepEqual(jobNames(job), names.slice(0, 1), job.join(" / "));
  }
});

test("an employer that ends in initials is read beside jobs whose employers do not", () => {
  const [first, second] = [["Developer", "Skyline Motors, S.A.", "2022 – Present"], ["Intern", "Maple Systems", "2019 – 2021"]];
  const names = ["Developer, Skyline Motors, S.A., 2022", "Intern, Maple Systems, 2019"];
  for (const order of [[0, 1, 2], [1, 0, 2], [0, 2, 1], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const [a, b] = [first, second].map((job) => order.map((i) => job[i]));
    assert.deepEqual(jobNames([...a, ...b]), names, order.join());
    assert.deepEqual(jobNames([...b, ...a]), names.toReversed(), order.join());
  }
});

test("a promotion or an employer that cannot be read leaves each job beside it its employer", () => {
  const place = "Toronto, Ontario, Canada";
  const layouts = [
    (employer: string, title: string, date: string, where: string) => [employer, title, date, where],
    (employer: string, title: string, date: string, where: string) => [employer, title, where, date],
    (employer: string, title: string, date: string, where: string) => [employer, title, [date, where].filter(Boolean).join(" | ")],
    (employer: string, title: string, date: string, where: string) => [employer, [title, where].filter(Boolean).join(" | "), date],
  ];
  const odd = [
    ["Maple Systems", "Team Lead", "2018 – 2019", place, "", "Analyst", "2016 – 2017", place],
    ["Maple Systems", "Team Lead", "2018 – 2019", "", "", "Analyst", "2016 – 2017", place],
    ["Maple Systems", "Team Lead", "2018 – 2019", place, "", "Analyst", "2016 – 2017", ""],
    ["Maple Systems", "Team Lead", "2018 – 2019", "", "", "Analyst", "2016 – 2017", ""],
    ["Maple Systems\n3 years 2 months", "Team Lead", "2018 – 2019", place, "", "Analyst", "2016 – 2017", place],
    ["Yahoo!", "Team Lead", "2018 – 2019", place],
    ["The President's Office", "Team Lead", "2018 – 2019", place],
    ["Siemens, A.G.", "Team Lead", "2018 – 2019", place],
  ];
  const jobs = threeJobs.slice(0, 2).map(([title, employer, date]) => [employer, title, date, place]);
  for (const layout of layouts) for (const length of ["", " (1 year 3 months)"]) for (const entry of odd) for (const count of [1, 2]) {
    const write = ([employer, title, date, where]: string[]) => layout(employer, title, date + length, where);
    const beside = [entry.slice(0, 4), entry.slice(4)].filter((job) => job.length);
    // "Siemens, A.G." reads as a place, so above the other jobs it leaves the section without an employer to open it.
    for (const at of [0, 1, 2].slice(entry[0] === "Siemens, A.G." ? 1 : 0, count + 1)) {
      const rows = jobs.slice(0, count).toSpliced(at, 0, ...beside).flatMap(write).join("\n").split("\n").filter(Boolean);
      const names = jobNames(rows);
      assert.deepEqual(threeNames.slice(0, count).filter((name) => !names.includes(name)), [], `${rows.join(" / ")}: ${names.join("; ")}`);
    }
  }
  const two = ["Kite Works", "Developer", "2024 – Present", place, "Yahoo!", "Team Lead", "2018 – 2019", "Ottawa, Ontario, Canada"];
  const roles = ["Kite Works", "2 years 3 months", "Developer", "2024 – Present", place, "Intern", "2022 – 2023", "Ottawa, Ontario, Canada"];
  for (const rows of [two, roles]) assert.deepEqual(jobNames(rows), threeNames.slice(0, 1));
  for (const end of ["\n", " | "]) {
    const rows = [["Yahoo!", "Team Lead", "2018 – 2019"], ...jobs].flatMap(([employer, title, date]) => [employer, place, title + end + date]);
    assert.deepEqual(jobNames(rows.join("\n").split("\n")).slice(-2), threeNames.slice(0, 2), rows.join(" / "));
  }
  const initials = ["Skyline Motors, S.A.", "Designer", "2024 – Present", place, ...roles.slice(0, 1), ...roles.slice(2)];
  assert.deepEqual(jobNames(initials), ["Designer, Skyline Motors, S.A., 2024", threeNames[0]]);
});

test("a line of a description never replaces the employer above or below it", () => {
  for (const country of ["Canada", "Toronto, Canada"]) for (const line of ["React, TypeScript, Node", "wider team", "Opened the store in Toronto"]) {
    for (const [layout, write] of Object.entries({
      "employer first": (title: string, employer: string, date: string) => [employer, title, date, line],
      "dates beside the title": (title: string, employer: string, date: string) => [employer, `${title} | ${date}`, line],
      "title first": (title: string, employer: string, date: string) => [title, employer, date, line],
    })) for (const first of ["Kite Works", "Northlake University"]) {
      const rows = [...write("Developer", `${first}, ${country}`, "2024 – Present"), ...write("Intern", `Walnut Press, ${country}`, "2022 – 2023")];
      assert.deepEqual(jobNames(rows), [`Developer, ${first}, 2024`, threeNames[1]], `${layout}: ${rows.join(" / ")}`);
    }
  }
  const below = [
    ["Maple Systems", "Greater Toronto Area", "2026 – Present", "Analyst"], ["Kite Works", "Greater Toronto Area", "2024 – 2025", "Developer"],
    ["Walnut Press", "Berlin, Germany", "2022 – 2023", "Intern"], ["Fern Labs", "Toronto, ON, Canada", "2020 – 2021", "Designer"],
  ];
  assert.ok(jobNames(below.flat()).includes(threeNames[2]));
  // The first description names a job of its own.
  const sentences = [
    "Maple Systems, UK", "Team Lead | 2026 – Present", "Worked with the lead at Oak Inc.", "Kite Works, Canada", "Developer | 2024 – 2025",
    "Opened the store in Toronto", "Walnut Press, Canada", "Intern | 2022 – 2023", "Built billing tools for shops",
  ];
  assert.deepEqual(jobNames(sentences).slice(1), threeNames.slice(0, 2));
  const dated = [
    "Team Lead", "Maple Systems | 2026 – Present", "Worked with the lead at Oak Inc.", "Developer", "Kite Works, Canada | 2024 – 2025",
    "Opened the store in Toronto", "Intern", "Walnut Press, Canada | 2022 – 2023", "Opened the store in Toronto",
  ];
  assert.deepEqual(jobNames(dated).slice(1), threeNames.slice(0, 2));
});

test("a place after \"at\" never replaces the job's employer", () => {
  for (const place of [
    "Toronto, ON", "Vancouver, B.C.", "Vancouver, B.C., Canada", "Washington, D.C.", "Remote",
    "Los Angeles, C.A.", "Boston, M.A.", "Austin, T.X.", "Portland, O.R.", "Toronto, O.N.",
  ]) {
    const title = `Developer at ${place}`;
    for (const rows of [
      [title, "Kite Works | 2024 – Present"], [title, "Kite Works", "2024 – Present"], ["Kite Works", title, "2024 – Present"],
      [`${title} | Kite Works | 2024 – Present`], [`${title} | 2024 – Present`, "Kite Works"], [title, "2024 – Present", "Kite Works"],
      [title, "Kite Works | 2024 – Present", `Intern at ${place}`, "Walnut Press | 2022 – 2023"],
      [`${title} | Kite Works | 2024 – Present`, `Intern at ${place} | Walnut Press | 2022 – 2023`],
    ]) assert.deepEqual(jobNames(rows), threeNames.slice(0, rows.join().includes("Intern") ? 2 : 1), rows.join(" / "));
  }
  for (const place of ["Toronto, ON", "Vancouver, B.C."]) assert.deepEqual(jobNames([`Developer at ${place} | 2024 – Present`]), []);
});

test("a place, office or duty beside the job never replaces an employer named after \"at\"", () => {
  const name = ["Developer, Maple Labs, 2024"];
  for (const country of ["UK", "US"]) {
    const title = `Developer at Maple Labs, ${country}`;
    for (const beside of ["Belfast", "Reading", "Berkshire", "Head office", "● Built billing tools"]) {
      for (const rows of [
        [`${title} | 2024 – Present`, beside], [title, "2024 – Present", beside], [title, beside, "2024 – Present"],
        [title, `${beside} | 2024 – Present`], ["Selected roles", `${title} | 2024 – Present`, beside],
      ]) assert.deepEqual(jobNames(rows), name, rows.join(" / "));
    }
  }
  for (const employer of ["Maple Labs, UK", "Maple Labs, USA", "Maple Labs, London, UK"])
    assert.deepEqual(jobNames(["Selected roles", `Developer at ${employer} | 2024 – Present`]), name);
});

test("a province's short name leaves the employer before it", () => {
  for (const [province, employer] of [
    ["PEI, Canada", "Spruce Design"], ["Prince Edward Island", "Spruce Design"], ["PEI", "Spruce Design, PEI"],
    ["P.E.I.", "Spruce Design, P.E.I."], ["P.E.I., Canada", "Spruce Design, P.E.I."],
  ]) {
    for (const rows of [[`Developer at Spruce Design, ${province} | 2022 – Present`], ["Developer", `Spruce Design, ${province}`, "2022 – Present"]])
      assert.deepEqual(jobNames(rows), [`Developer, ${employer}, 2022`], rows.join(" / "));
  }
});

test("an employer written in lower case is still an employer", () => {
  const names = ["lululemon", "Société de transport de Montréal", "Engineers without Borders", "Boeing canada"];
  for (const name of names) {
    assert.deepEqual(jobNames(["Developer", `${name}, Canada`, "2024 – Present"]), [`Developer, ${name}, 2024`]);
    assert.deepEqual(jobNames([name, "Developer | 2024 – Present", "React, TypeScript, Node"]), [`Developer, ${name}, 2024`]);
    assert.deepEqual(jobNames([name, "Developer", "Toronto, Canada", "2024 – Present"]), [`Developer, ${name}, 2024`]);
  }
});

test("a line under the heading is no employer when the jobs below it show theirs", () => {
  for (const country of ["", ", Canada"]) {
    const rows = written((title, employer, date) => [title, employer + country, date]);
    assert.deepEqual(jobNames(["Selected roles", ...rows]), threeNames, country);
  }
  for (const employer of ["Kite Works, Pune, India", "Kite & Ash, Pune, India", "Northlake University, Canada"])
    assert.deepEqual(jobNames(["Selected roles", "2024 – Present", employer, "Developer"]), [`Developer, ${employer.split(",")[0]}, 2024`]);
  const below = written((title, employer, date) => [title, date, employer, "Toronto, ON"]);
  assert.deepEqual(jobNames(["Selected roles", ...below]), threeNames);
  const oneLine = ["Developer, Kite Works, Canada | 2024 – Present", "Intern, Walnut Press | 2022 – 2023"];
  assert.deepEqual(jobNames(["Selected roles", ...oneLine]), threeNames.slice(0, 2));
});

test("an employer named like a place or a suffix is still read", () => {
  for (const employer of ["UN", "United Way Bay Area", "Habitat for Humanity Greater Toronto Area", "Georgia", "Studio, C"])
    assert.deepEqual(jobNames(["Developer", employer, "2024 – Present"]), [`Developer, ${employer}, 2024`]);
  for (const employer of ["Limited Brands", "Corporation of the City of Waterloo", "Kite Works, Ltd."])
    assert.deepEqual(jobNames([`Developer, ${employer} | 2024 – Present`]), [`Developer, ${employer}, 2024`]);
});

test("a location stays whole when it starts with the employer's name", () => {
  const location = (row: string) => parse([`Experience\n${row} | 2024 – Present`]).workHistory[0].location;
  assert.equal(location("York | Developer | York, ON"), "York, ON");
  assert.equal(location("Kit | Developer | Kitchener, ON"), "Kitchener, ON");
  assert.equal(location("Developer | Kite Works, Toronto, ON"), "Toronto, ON");
  const above = parse(["Experience\nYork\nDeveloper | York, ON | 2024 – Present"]).workHistory[0];
  assert.deepEqual([above.company, above.location], ["York", "York, ON"]);
});

test("a resume of hundreds of jobs is read well inside the time the page allows", () => {
  const rows = Array.from({ length: 400 }, () => ["Developer", "Kite Works, Canada", "2021 – 2022", "Toronto, Canada", "• Wrote docs"]);
  const start = performance.now();
  assert.equal(jobNames(rows.flat()).length, 400);
  assert.ok(performance.now() - start < 10_000);
});

test("a name that is no city stays the employer beside places on other lines", () => {
  for (const employer of ["Kite Works Inc.", "Kite & Walnut", "Northlake University"]) {
    const rows = ["Developer", `${employer}, Canada`, "2024 – Present", "Berlin, Germany"];
    assert.deepEqual(jobNames(rows), [`Developer, ${employer}, 2024`]);
  }
  const rows = ["Developer, Canada", "Kite Works", "2024 – Present", "Berlin, Germany"];
  assert.deepEqual(jobNames(rows), threeNames.slice(0, 1));
  for (const employer of ["EY", "United Nations", "European Union"])
    assert.deepEqual(jobNames(["Developer", employer, "2024 – Present"]), [`Developer, ${employer}, 2024`]);
});

test("a job never reaches past a bullet or a labelled line for its title", () => {
  for (const line of ["- Built billing tools", "Technologies: React, Go"]) {
    const rows = ["Kite Works", "2024 – Present", line, "Intern", "Walnut Press", "2022 – 2023"];
    assert.deepEqual(jobNames(rows), threeNames.slice(1, 2), line);
  }
});

test("a role listed without its employer never takes a place as one", () => {
  assert.deepEqual(jobNames(["Developer", "Toronto, ON", "2024 – Present"]), []);
  const first = ["Developer, Kite Works, 2024"];
  for (const place of ["Toronto, ON", "Toronto, Ontario, Canada", "Berlin, Germany"]) {
    assert.deepEqual(jobNames(["Kite Works", "Developer", "2024 – Present", place, "Intern", "2022 – 2023", place]), first, place);
    assert.deepEqual(jobNames(["Kite Works", "Developer", place, "2024 – Present", "Intern", place, "2022 – 2023"]), first, place);
  }
});

test("a university keeps its name where a place follows it", () => {
  for (const place of ["ON", "Ontario", "Canada", "Waterloo, ON", "Waterloo, Canada"]) {
    const rows = ["Research Assistant", `Northlake University, ${place}`, "2024 – 2025", "Developer", "Kite Works", "2022 – 2023"];
    assert.deepEqual(jobNames(rows), ["Research Assistant, Northlake University, 2024", "Developer, Kite Works, 2022"], place);
  }
  for (const place of ["College Station, TX", "College Station, Texas"])
    assert.deepEqual(jobNames(["Kite Works", place, "Developer", "2024 – Present"]), threeNames.slice(0, 1), place);
});

test("a labelled line inside a school keeps the degree and year below it", () => {
  for (const label of ["Awards: Westbridge College Medal 2021", "Interests: Robotics"]) {
    const review = parse([`Education\nNorthlake University\n${label}\nBachelor of Science | 2022 – 2026`]);
    assert.equal(review.fields.school, "Northlake University", label);
    assert.equal(review.fields.degree, "Bachelor of Science", label);
    assert.equal(review.fields.graduationYear, 2026, label);
  }
  const skills = parse(["Education\nNorthlake University\nSkills: Go, SQL\nBachelor of Science | 2022 – 2026"]);
  assert.deepEqual(skills.fields.skills, ["Go", "SQL"]);
  assert.equal(skills.fields.degree, "Bachelor of Science");
  assert.equal(skills.fields.graduationYear, 2026);
  for (const list of ["Payroll, scheduling,\nMS Excel, MS Word", "Payroll, scheduling\nMS Excel, MS Word"]) {
    for (const [below, degree] of [
      ["", undefined],
      ["\nBachelor of Commerce | 2022 – 2026", "Bachelor of Commerce"],
      ["\nBachelor of Commerce, Accounting\n2022 – 2026", "Bachelor of Commerce, Accounting"],
    ]) {
      const review = parse([`Education\nNorthlake University\nSkills: ${list}${below}`]);
      assert.deepEqual(review.fields.skills, ["Payroll", "scheduling", "MS Excel", "MS Word"], list + below);
      assert.equal(review.fields.degree, degree, list + below);
    }
  }
  const mixed = parse([`Experience
Developer at Kite Works | 2024 – Present
Education: Northlake University
Bachelor of Science | 2022 – 2026`]);
  assert.equal(mixed.fields.degree, "Bachelor of Science");
  assert.equal(mixed.fields.graduationYear, 2026);
});

// Such a line used to stay in the section above it unless its text held a date, a school or a degree.
test("a jobs, school or projects heading beside its text opens that section", () => {
  const jobs = "Experience\nDeveloper at Kite Works | 2024 – Present\nIntern at Walnut Press | 2022 – 2023";
  const school = "Education\nNorthlake University\nBachelor of Science | 2018 – 2022";
  const analyst = "Experience: Data Analyst at Acorn Labs\n2023 – Present";

  const graduate = parse([`${school}\n${analyst}\n• Built an app for the Class of 2028`]);
  assert.equal(graduate.fields.graduationYear, 2022);
  assert.equal(graduate.fields.currentRole, "Data Analyst");
  for (const above of [jobs, school]) {
    const review = parse([`${above}\nProjects: Fern | A field guide`]);
    assert.deepEqual(review.projects.map((project) => project.name), ["Fern"], above);
  }
  const degree = parse([`${jobs}\nEducation: Northlake\nBachelor of Science | 2018 – 2022`]);
  assert.equal(degree.fields.degree, "Bachelor of Science");
  assert.equal(degree.fields.graduationYear, 2022);
  const job = parse([`Projects\nFern | A field guide\n${analyst}`]);
  assert.deepEqual(job.workHistory.map(({ position, company }) => [position, company]), [["Data Analyst", "Acorn Labs"]]);
  assert.deepEqual(job.projects.map((project) => project.name), ["Fern"]);
  const skills = parse([`${jobs}\nSkills: React, SQL\nKanban\nEducation: Northlake\nBachelor of Science | 2018 – 2022`]);
  assert.deepEqual(skills.fields.skills, ["React", "SQL", "Kanban"]);
});

test("inline technologies belong to the project or job, not a new list of skills", () => {
  const page = `Projects
Fern | Field guide
Technologies: TypeScript, SQL
Oak | Tree survey
Experience
Engineer at Kite Works | 2022–2024
Technologies: React
Developer at Walnut Press | 2024–Present`;
  const review = parse([page]);
  assert.deepEqual(review.projects.map((project) => project.name), ["Fern", "Oak"]);
  assert.equal(review.fields.currentRole, "Developer");
  assert.equal(review.skillSource, "mentions");
  assert.deepEqual(review.fields.skills, ["TypeScript", "SQL", "React"]);
  for (const list of ["Technologies\nRust", "Skills: Rust"]) {
    assert.deepEqual(parse([page + "\n" + list]).fields.skills, ["Rust"]);
  }
});

test("inline section labels stay in search and evidence but not in suggested values", () => {
  const review = parse([`Skills: SQL
Education: Northlake University | 2022–2026
Experience: Developer at Kite Works | 2025–Present
Projects: Fern | A field guide`]);
  assert.equal(review.fields.school, "Northlake University");
  assert.equal(review.fields.currentRole, "Developer");
  assert.equal(review.projects[0].name, "Fern");
  assert.deepEqual(search(review.index, "Education Northlake"), review.evidence.school);
  assert.equal(review.lines[1].text, "Education: Northlake University | 2022–2026");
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

test("a qualified MS, employer and regional LinkedIn link leave the contact columns independent", () => {
  const review = parse([`Rowan Example
Computer Science, MS in AI
Developer at Kite, Inc.
Developer at Kite.works | Boston, MA
https://ca.linkedin.com/in/rowan
rowan.example
Education
Northlake University | Boston, MA
Computer Science, MS in AI`]);
  assert.equal(review.fields.location, "Boston, MA");
  assert.equal(review.fields.degree, "Computer Science, MS in AI");
  assert.equal(review.fields.linkedinUrl, "https://linkedin.com/in/rowan");
  assert.equal(review.fields.personalWebsite, "https://rowan.example");
});

// A PDF glyph can map to NUL, which PostgreSQL cannot store in a text field.
test("cleaned school and skills survive a PostgreSQL write after selection", async (t) => {
  const review = parse(["Edu\u0000cation\nNorth\u0000lake University\nSkills: Py\u0000thon, G\u001fit"]);
  const skills = review.fields.skills;
  assert.ok(Array.isArray(skills));
  const fields = profileFields.parse(selectedChanges(proposals(review, draft), skills, draft));
  const expected = { school: "Northlake University", skills: ["Python", "Git"] };
  assert.deepEqual(fields, expected);
  assert.deepEqual(search(review.index, "Northlake"), [1]);
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec("CREATE TEMP TABLE imported (school text, skills text[])");
  await db.query("INSERT INTO imported VALUES ($1, $2)", [fields.school, fields.skills]);
  const saved = await db.query("SELECT school, skills FROM imported");
  assert.deepEqual(saved.rows, [expected]);
});

test("legacy draft text passes the shared save schema without losing work history breaks", () => {
  const loaded = {
    school: draftLine("North\u001flake University"),
    location: draftLine("New\tYork"),
    skills: draftList(["Py\u001fthon", "Power\tBI"]),
    personalWebsite: draftUrl("https://rowan.\texample"),
    experienceSummary: draftSummary("Developer\u007f\nKite Works"),
  };
  assert.deepEqual(profileFields.parse(loaded), {
    school: "Northlake University",
    location: "New York",
    skills: ["Python", "Power BI"],
    personalWebsite: "https://rowan.example",
    experienceSummary: "Developer\nKite Works",
  });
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
