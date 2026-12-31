// Save includes unfinished entries, and a conflict keeps this tab's edits without dropping the other tab's list.
import assert from "node:assert/strict";
import { test } from "node:test";
import { addEntry, keepEdits, profileDraft, profileSubmission } from "./editor.ts";
import { profileFieldError, profileFields } from "./profileFields.ts";
import { saveResume } from "./saveResume.ts";
import { torontoDate, torontoLong, torontoShort, torontoYmd } from "../torontoDate.ts";

test("saving includes each unfinished entry once without committing it to the draft", () => {
  const draft = profileDraft({ skills: ["Go"], primarySkills: ["SQL"], resumeFileName: "Engineering.pdf" });
  const form = new FormData();
  form.set("skills", " Rust ");
  form.set("primarySkills", "Go");
  form.set("desiredRoles", "Firmware engineer");
  form.set("desiredLocations", "Waterloo");
  const fields = profileSubmission(draft, form);
  assert.deepEqual(fields.skills, ["Go", "Rust"]);
  assert.deepEqual(fields.primarySkills, ["SQL", "Go"]);
  assert.deepEqual(fields.desiredRoles, ["Firmware engineer"]);
  assert.deepEqual(fields.desiredLocations, ["Waterloo"]);
  assert.equal("resumeFileName" in fields, false);
  assert.deepEqual(draft.skills, ["Go"]);
  assert.deepEqual(addEntry(fields.skills, "rust"), ["Go", "Rust"]);
  assert.deepEqual(addEntry(fields.skills, "  "), ["Go", "Rust"]);
});

test("a conflicting save keeps local edits and takes the other tab's untouched answers", () => {
  const base = profileDraft({ headline: "Engineering co-op", location: "Toronto", skills: ["Go"] });
  const draft = { ...base, headline: "Systems engineer", minSalary: 72500 };
  const latest = profileDraft({ headline: "Developer", location: "Waterloo", skills: ["Go", "Python"] });
  const retry = keepEdits(base, draft, latest);
  assert.equal(retry.headline, "Systems engineer");
  assert.equal(retry.minSalary, 72500);
  assert.equal(retry.location, "Waterloo");
  assert.deepEqual(retry.skills, ["Go", "Python"]);
  const form = new FormData();
  form.set("skills", "Rust");
  assert.deepEqual(profileSubmission(retry, form).skills, ["Go", "Python", "Rust"]);
});

test("a full newer top skills list is kept when this box is not submitted", () => {
  const base = profileDraft({ primarySkills: ["Go"] });
  const latest = profileDraft({ primarySkills: ["Go", "Python", "Rust", "SQL", "C"] });
  const retry = keepEdits(base, base, latest);
  assert.deepEqual(retry.primarySkills, ["Go", "Python", "Rust", "SQL", "C"]);
  assert.deepEqual(profileSubmission(retry, new FormData()).primarySkills, retry.primarySkills);
});

// The editor needs a control name and the limit, not the rejected text.
test("validation identifies overlong text, individual entries and invalid web links", () => {
  const headline = "Embedded systems engineer building tools for industrial automation. ".repeat(5).slice(0, 301);
  assert.equal(profileFields.safeParse({ headline: headline.slice(0, 300) }).success, true);
  for (const [field, value, explanation] of [
    ["headline", headline, /300 characters/],
    ["desiredRoles", ["Developer", headline], /300 characters.*entry 2/],
    ["personalWebsite", "ftp://portfolio.example.org", /https/],
    ["minSalary", 72_500_000_000_000_000, /up to 2,147,483,647\.$/],
  ] as const) {
    const result = profileFields.safeParse({ [field]: value });
    assert.ok(!result.success);
    const problem = profileFieldError(result.error);
    assert.equal(problem.field, field);
    assert.match(problem.error, explanation);
    assert.ok(!problem.error.includes(headline));
  }
});

test("evening timestamps use the Toronto calendar day", () => {
  assert.equal(torontoDate.format(new Date("2026-07-07T03:59:59Z")), "Jul 6, 2026");
  assert.equal(torontoDate.format(new Date("2026-07-07T04:00:00Z")), "Jul 7, 2026");
  assert.equal(torontoDate.format(new Date("2026-12-31T04:59:59Z")), "Dec 30, 2026");
  assert.equal(torontoDate.format(new Date("2026-12-31T05:00:00Z")), "Dec 31, 2026");
  assert.equal(torontoShort.format(new Date("2026-12-31T04:59:59Z")), "Dec 30");
  assert.equal(torontoLong.format(new Date("2026-12-31T04:59:59Z")), "December 30, 2026");
  assert.equal(torontoYmd(new Date("2026-12-31T04:59:59Z")), "2026-12-30");
});

test("a stale resume revision does not write", async () => {
  const body = new FormData();
  body.set("action", "remove");
  body.set("revision", "2026-01-01T00:00:00.000Z");
  body.set("fields", JSON.stringify({ headline: "Systems engineer" }));
  const request = new Request("https://waterloo.app/api/profile/resume", {
    method: "POST",
    headers: { "x-waterloo-profile": "save" },
    body,
  });
  let wrote = false;
  const response = await saveResume(request, "student", {} as never, {
    findUnique: async () => ({ id: "profile", userId: "student", updatedAt: new Date("2026-07-01T00:00:00.000Z"), resumeUrl: "student/1-Engineering.pdf" }),
    update: async () => { wrote = true; throw new Error("write"); },
    create: async () => { wrote = true; throw new Error("write"); },
  } as never);
  assert.equal(response.status, 409);
  assert.equal(wrote, false);
});

test("a removal that already happened still saves the draft", async () => {
  const updatedAt = new Date("2026-07-01T00:00:00.000Z");
  const previous = { id: "profile", userId: "student", updatedAt, resumeUrl: null, resumeFileName: null };
  const body = new FormData();
  body.set("action", "remove");
  body.set("revision", updatedAt.toISOString());
  body.set("fields", JSON.stringify({ headline: "Systems engineer" }));
  const request = new Request("https://waterloo.app/api/profile/resume", {
    method: "POST",
    headers: { "x-waterloo-profile": "save" },
    body,
  });
  let headline = "";
  const response = await saveResume(request, "student", {} as never, {
    findUnique: async () => previous,
    update: async ({ data }: { data: { headline: string; resumeUrl: null } }) => {
      headline = data.headline;
      return { ...previous, ...data, updatedAt };
    },
    create: async () => { throw new Error("create"); },
  } as never);
  assert.equal(response.status, 200);
  assert.equal(headline, "Systems engineer");
});
