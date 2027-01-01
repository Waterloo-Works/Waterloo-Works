import assert from "node:assert/strict";
import { test } from "node:test";
import { zipSync, strToU8 } from "fflate";
import { proposals, selectedChanges, undoImport, type Editable } from "./choices.ts";
import { parse } from "./parse.ts";
import { search } from "./index.ts";
import { extract, docMime } from "./extract.ts";
import { eligible, enrich } from "./enrich.ts";
import { validateFile, maxFileSize } from "./file.ts";
import { saveResume } from "../../profile/saveResume.ts";

const draft: Editable = {
  currentRole: "Existing role",
  skills: ["Go", "SQL"],
  location: "",
  school: "",
  degree: "",
  graduationYear: null,
  linkedinUrl: "",
  githubUrl: "",
  personalWebsite: "",
  experienceSummary: "",
};
const text = [
  "Jordan Sample",
  "jordan@example.com",
  "Experience",
  "Software Engineer at Shopify",
  "2024 - Present",
  "• Built a Node.js service",
  "Education",
  "University of Waterloo",
  "BS Computer Science 2027",
  "Skills: SQL, C++, React",
];

test("results that name an employer stay with the preceding job with or without a number", () => {
  const blank = { ...draft, currentRole: "" };
  for (const join of ["at", "@"]) {
    const employer = `${join} Pine Labs`;
    for (const result of [
      `Increased revenue by 20% ${employer}`, `Saved clients $500 ${employer}`,
      `Cut wait times ${employer} by 30%`, `Raised sales 2x ${employer}`,
      `Increased revenue ${employer}`, `Cut wait times ${employer}`, `Saved clients money ${employer}`,
      `Raised sales across Canada ${employer}`, `Grew enrollment ${employer}`, `Increased engineer output ${employer}`,
      `Cut Wait Times ${employer}`, `Increased revenue as manager ${employer}`, `Increased revenue per customer ${employer}`,
      `Reduced turnover ${employer}`, `Cut staff turnover ${employer}`, `Launched newsletter ${employer}`, `Delivered orders faster ${employer}`,
    ]) {
      for (const suffix of ["", ", 2019 – 2020", " | 2019 – 2020"]) {
        const bullet = result + suffix;
        const review = parse([`Experience\nAnalyst at Pine Labs | 2018 – 2020\n• ${bullet}\n2022 – Present\nWalnut Press\nIntern`]);
        const choices = proposals(review, blank);
        assert.deepEqual(selectedChanges(choices, [], blank), { currentRole: "Intern" }, bullet);
        assert.equal(choices.find((c) => c.key === "experienceSummary")?.value,
          "Analyst at Pine Labs · 2018 – 2020\nIntern at Walnut Press · 2022 – Present");
        assert.deepEqual(review.evidence.currentRole, [3, 4, 5]);
        assert.deepEqual(review.workHistory[0].highlights, [{ text: bullet, evidence: [2] }]);
      }
    }
    for (const title of [
      "Tier 2 Support", "3D Artist", "100% Remote Developer", "Director of Operations", "Registered nurse", "Barista",
      "Cut and Sew Designer", "Cut flower grower", "Raised floor technician",
    ]) {
      assert.equal(parse([`Experience\n● ${title} ${join} Rose Labs | 2022 – Present`]).fields.currentRole, title);
    }
  }
});

test("numeric names and job levels stay in the title or employer instead of describing a result", () => {
  const blank = { ...draft, currentRole: "" };
  for (const [title, company] of [
    ["1 to 1 Tutor", "Rose Labs"], ["Tutor", "1 to 1 Learning"], ["K to 12 Tutor", "2 by 4 Studio"],
    ["Cut and Sew Designer II", "Rose Labs"], ["Cut flower grower 2", "Rose Labs"],
    ["Raised floor technician III", "Rose Labs"], ["Closed caption editor Level 2", "Rose Labs"],
  ]) {
    for (const header of [`${title} at ${company}`, `● ${title} @ ${company}`, `${title}\n${company}`]) {
      const choices = proposals(parse([`Experience\n${header} | 2022 – Present`]), blank);
      assert.deepEqual(selectedChanges(choices, [], blank), { currentRole: title });
      assert.equal(choices.find((c) => c.key === "experienceSummary")?.value, `${title} at ${company} · 2022 – Present`);
    }
  }
});

test("a Co-op qualifier beats an award bullet but yields to a separate title", () => {
  const blank = { ...draft, currentRole: "" };
  for (const date of ["Sep 2022 – Present", "Sep 2022 –\nPresent", "Sep 2022\n– Present"]) {
    const header = `Kite Works | ${date} | Co-op`;
    const review = parse([`Experience\n${header}\n• Employee of the Month`]);
    const choices = proposals(review, blank);
    assert.deepEqual(selectedChanges(choices, [], blank), { currentRole: "Co-op" });
    assert.equal(choices.find((c) => c.key === "experienceSummary")?.value, "Co-op at Kite Works · Sep 2022 – Present");
    assert.deepEqual(review.workHistory[0].highlights, [{ text: "Employee of the Month", evidence: [date.includes("\n") ? 3 : 2] }]);
    for (const title of ["● Barista", "Line Cook", "line cook", "Software Developer", "1 to 1 Tutor", "● 1 to 1 Tutor"]) {
      assert.equal(parse([`Experience\n${header}\n${title}`]).fields.currentRole, title.replace("● ", ""));
    }
  }
});

test("competing marked and plain titles without a clue need explicit selection", () => {
  const blank = { ...draft, currentRole: "" };
  const earlier = "Experience\nAnalyst at Pine Labs | 2018 – 2020";
  for (const title of ["Line Cook", "Pilot"]) {
    const review = parse([`${earlier}\n● ${title}\n2022 – Present\nRose Labs\nToronto`]);
    const choices = proposals(review, blank);
    const role = choices.find((c) => c.key === "currentRole")!;
    assert.equal(role.value, "Toronto");
    assert.equal(role.checked, false);
    assert.deepEqual(selectedChanges(choices, [], blank), {});
    assert.deepEqual(selectedChanges([{ ...role, checked: true }], [], blank), { currentRole: "Toronto" });
    assert.deepEqual(selectedChanges([{ ...role, checked: true, value: title }], [], blank), { currentRole: title });
  }
  for (const title of ["Tester", "Barista", "Director of Operations"]) {
    const review = parse([`${earlier}\n● ${title}\n2022 – Present\nRose Labs\nToronto`]);
    assert.deepEqual(selectedChanges(proposals(review, blank), [], blank), { currentRole: title });
  }
  const separate = parse([`${earlier}\nPilot at Willow | 2022 – Present\n● Line Cook\n2022 – Present\nRose Labs\nToronto`]);
  assert.deepEqual(selectedChanges(proposals(separate, blank), [], blank), { currentRole: "Pilot" });
});

test("DOCX extraction, source evidence and exact same-line search", async () => {
  const xml =
    '<w:document xmlns:w="urn:demo">' +
    text.map((line) => "<w:p><w:t>" + line + "</w:t></w:p>").join("") +
    "</w:document>";
  const file = new File([new Uint8Array(zipSync({ "word/document.xml": strToU8(xml) }))], "resume.docx", {
    type: docMime,
  });
  const result = parse((await extract(file)).pages);
  assert.equal(result.fields.school, "University of Waterloo");
  assert.equal(result.lines[result.evidence.school[0]].text, result.fields.school);
  assert.deepEqual(search(result.index, "C++ sql"), [9]);
  assert.deepEqual(search(result.index, "C++ Node.js"), []);
  assert.deepEqual(search(structuredClone(result.index), "constructor"), []);
});

test("apply only reviewed profile fields and undo without erasing later changes", () => {
  const result = parse([text.join("\n")]);
  const choices = proposals(result, draft);
  assert.equal(choices.find((c) => c.key === "currentRole")?.checked, false);
  const summary = choices.find((c) => c.key === "experienceSummary")!;
  assert.equal(summary.checked, false);
  assert.match(summary.value, /Software Engineer at Shopify/);
  const chosen = choices.map((c) => ({ ...c, checked: c.key === "school", value: "Corrected school" }));
  const change = selectedChanges(chosen, ["sql", "C++"], draft);
  assert.deepEqual(change, { school: "Corrected school", skills: ["Go", "SQL", "C++"] });
  assert.deepEqual(undoImport({ ...draft, ...change }, draft, change), draft);
  const later = { ...draft, ...change, school: "Manually edited", skills: ["Go", "SQL", "C++", "Rust"] };
  assert.deepEqual(undoImport(later, draft, change), {
    ...draft,
    school: "Manually edited",
    skills: ["Go", "SQL", "Rust"],
  });
});

test("mentions are distinct from listed skills and past roles do not set a title", () => {
  const result = parse(["Experience\nSoftware Engineer at Shopify\n2023 - 2024\n• Used Python and React"]);
  assert.equal(result.skillSource, "mentions");
  assert.equal(result.fields.currentRole, undefined);
});

test("employer lookup sends only the company and checks competing domains locally", async () => {
  const calls: string[] = [];
  const provider = {
    name: "Epochal" as const,
    async search(q: string) {
      calls.push(q);
      return ["shopify.com", "shopify.io", "unrelated.com"].map((host) => ({
        url: "https://" + host,
        title: host,
      }));
    },
  };
  assert.equal(eligible("jordan@example.com"), false);
  assert.equal((await enrich(provider, "jordan@example.com")).status, "unavailable");
  assert.deepEqual(calls, []);
  const result = await enrich(provider, "Shopify", [
    { label: "Shopify", page: 1, url: "https://shopify.com/private" },
  ]);
  assert.deepEqual(calls, ["Shopify official website"]);
  assert.equal(result.website, "https://shopify.com");
  assert.equal(result.basis, "resume_link");
  assert.equal((await enrich(provider, "Shopify")).status, "ambiguous");
});

const pdf = (text = "%PDF-1.7") => new File([text], "resume.pdf", { type: "application/pdf" });
test("reject empty, mismatched and oversized files", async () => {
  for (const file of [
    pdf(""),
    pdf("oops"),
    pdf("x".repeat(maxFileSize + 1)),
    new File(["%PDF-"], "x.docx", { type: docMime }),
  ])
    assert.ok(await validateFile(file));
});

const revision = "2026-01-01T00:00:00.000Z";
function submit(fields: object = {}, action = "replace", version = revision, file = pdf(), confirm = true) {
  const body = new FormData();
  body.set("action", action);
  body.set("fields", JSON.stringify(fields));
  body.set("revision", version);
  if (action === "replace") body.set("resume", file);
  return new Request("http://localhost/api/profile/resume", {
    method: "POST",
    body,
    headers: confirm ? { "x-waterloo-profile": "save" } : {},
  });
}

function mock(mode = "ok") {
  const operations: string[] = [];
  const before = {
    updatedAt: new Date(revision),
    userId: "a",
    id: "profile",
    resumeUrl: "a/123-first.pdf",
    headline: "Original",
  };
  let row: Record<string, unknown> | null = mode === "new" ? null : before;
  const client = {
    storage: {
      from: (bucket: string) => {
        assert.equal(bucket, "resumes");
        return {
          upload: async (path: string) => {
            operations.push("upload " + path);
            return mode === "uploadError" ? { error: new Error() } : { data: { path } };
          },
          remove: async ([key]: string[]) => {
            operations.push("remove " + key);
            return { error: null };
          },
        };
      },
    },
  };
  const store = {
    findUnique: async ({ where }: { where: object }) => {
      assert.deepEqual(where, { userId: "a" });
      return row;
    },
    update: async ({ where, data }: { where: object; data: object }) => {
      assert.deepEqual(where, { id: before.id, updatedAt: before.updatedAt });
      operations.push("update");
      if (mode === "conflict") throw { code: "P2025" };
      row = { ...before, ...data };
      if (mode === "lostResponse") throw new Error("timeout");
      return row;
    },
    create: async ({ data }: { data: Record<string, unknown> }) => {
      operations.push("create");
      row = data;
      return row;
    },
  };
  type Args = Parameters<typeof saveResume>;
  return {
    operations,
    read: () => row,
    run: (req: Request) => saveResume(req, "a", client as unknown as Args[2], store as unknown as Args[3]),
  };
}

test("no writes for old upload requests, managed fields, invalid files, stale edits or unsafe links", async () => {
  const m = mock();
  for (const req of [
    submit({}, "replace", revision, pdf(), false),
    submit({ resumeUrl: "x" }),
    submit({ userId: "b" }),
    submit({ resumeRawText: "x" }),
    submit({ githubUrl: "javascript:bad" }),
    submit({}, "replace", "new"),
    submit({}, "replace", revision, pdf("broken")),
  ]) {
    assert.ok((await m.run(req)).status >= 400);
  }
  assert.deepEqual(m.operations, []);
});

test("replace commits under the owner before cleanup and returns a private download route", async () => {
  const m = mock();
  const response = await m.run(submit({ school: "Reviewed" }));
  assert.equal(response.status, 200);
  assert.match(m.operations[0], /^upload a\/\d+-[a-f0-9-]+-resume.pdf$/);
  assert.deepEqual(m.operations.slice(1), ["update", "remove a/123-first.pdf"]);
  const { profile } = await response.json();
  assert.equal(profile.headline, "Original");
  assert.equal(profile.school, "Reviewed");
  assert.equal(profile.resumeUrl, "/api/profile/resume");
  assert.ok(!("resumeRawText" in profile));
  assert.equal(m.read()?.resumeRawText, null);
});

test("file-only create and confirmed removal", async () => {
  const fresh = mock("new");
  assert.equal((await fresh.run(submit({}, "replace", "new"))).status, 200);
  assert.equal(fresh.read()?.userId, "a");
  assert.equal(fresh.read()?.school, undefined);
  const m = mock();
  assert.equal((await m.run(submit({}, "remove"))).status, 200);
  assert.deepEqual(m.operations, ["update", "remove a/123-first.pdf"]);
  assert.equal(m.read()?.resumeUrl, null);
});

test("concurrent change cleans only the new object and preserves the old one", async () => {
  const m = mock("conflict");
  assert.equal((await m.run(submit())).status, 409);
  assert.deepEqual(m.operations.slice(1), ["update", m.operations[0].replace("upload ", "remove ")]);
  assert.equal(m.read()?.resumeUrl, "a/123-first.pdf");
});

test("upload failure and uncertain commit never delete the referenced object", async () => {
  const m = mock("uploadError");
  assert.equal((await m.run(submit())).status, 502);
  assert.equal(m.operations.length, 1);
  const uncertain = mock("lostResponse");
  assert.equal((await uncertain.run(submit())).status, 500);
  assert.deepEqual(uncertain.operations.slice(1), ["update"]);
});
