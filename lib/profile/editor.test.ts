// Profile save audit: Save must include unfinished entries and allow the same draft to be retried after a conflict.
import assert from "node:assert/strict";
import { test } from "node:test";
import { addEntry, keepEdits, profileDraft, profileSubmission } from "./editor.ts";
import { profileFieldError, profileFields, saveAgain } from "./profileFields.ts";
import { saveResume } from "./saveResume.ts";
import { torontoDate } from "../torontoDate.ts";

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
  const latest = profileDraft({ headline: "Developer", location: "Waterloo", skills: ["Python"] });
  const form = new FormData();
  form.set("skills", "Rust");
  const retry = keepEdits(base, draft, latest, form);
  assert.equal(retry.headline, "Systems engineer");
  assert.equal(retry.minSalary, 72500);
  assert.equal(retry.location, "Waterloo");
  assert.deepEqual(retry.skills, ["Go"]);
  assert.deepEqual(profileSubmission(retry, form).skills, ["Go", "Rust"]);
});

// Profile field audit: the editor needs a control name and the limit, not the rejected text.
test("validation identifies overlong text, individual entries and invalid web links", () => {
  const headline = "Embedded systems engineer building tools for industrial automation. ".repeat(5).slice(0, 301);
  assert.equal(profileFields.safeParse({ headline: headline.slice(0, 300) }).success, true);
  for (const [field, value, explanation] of [
    ["headline", headline, /300 characters/],
    ["desiredRoles", ["Developer", headline], /300 characters.*entry 2/],
    ["personalWebsite", "ftp://portfolio.example.org", /https/],
  ] as const) {
    const result = profileFields.safeParse({ [field]: value });
    assert.ok(!result.success);
    const problem = profileFieldError(result.error);
    assert.equal(problem.field, field);
    assert.match(problem.error, explanation);
    assert.ok(!problem.error.includes(headline));
  }
});

// The profile and submission audit found that UTC servers displayed the next day in Waterloo.
test("Toronto dates roll over at local midnight in summer and winter", () => {
  assert.equal(torontoDate.format(new Date("2026-07-07T03:59:59Z")), "Jul 6, 2026");
  assert.equal(torontoDate.format(new Date("2026-07-07T04:00:00Z")), "Jul 7, 2026");
  assert.equal(torontoDate.format(new Date("2026-12-31T04:59:59Z")), "Dec 30, 2026");
  assert.equal(torontoDate.format(new Date("2026-12-31T05:00:00Z")), "Dec 31, 2026");
});

// A save in another tab must not tell the person to reload, which would drop the draft.
test("a conflicting resume save says to press Save again and does not write", async () => {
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
  assert.deepEqual(await response.json(), { error: "Press Save again." });
  assert.equal(saveAgain, "Press Save again.");
  assert.equal(wrote, false);
});
