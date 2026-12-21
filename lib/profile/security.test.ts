import assert from "node:assert/strict";
import { test } from "node:test";
import { profileFields } from "./profileFields.ts";
import { getResumePath } from "./resume-upload-server.ts";

test("accepts an ordinary profile edit", () => {
  const fields = { headline: "Software co-op", skills: ["TypeScript"], yearsOfExperience: null };
  assert.deepEqual(profileFields.parse(fields), fields);
});

test("rejects system-managed profile fields", () => {
  assert.equal(profileFields.safeParse({ isPublic: true }).success, false);
  for (const field of ["user", "userId", "id", "isAdmin", "resumeUrl", "resumeRawText", "completionScore"]) {
    assert.equal(profileFields.safeParse({ [field]: null }).success, false, field);
  }
});

test("accepts an owned résumé key and migrates the format of a legacy URL", () => {
  const path = "account/123-resume.pdf";
  assert.equal(getResumePath(path, "account"), path);
  assert.equal(
    getResumePath(`https://storage.example/storage/v1/object/sign/resumes/${path}?token=old`, "account"),
    path,
  );
});

test("rejects résumé keys outside the current user's storage folder", () => {
  assert.equal(getResumePath("another/123-resume.pdf", "account"), null);
  assert.equal(getResumePath("account/folder/123-resume.pdf", "account"), null);
  assert.equal(getResumePath("https://storage.example/another/123-resume.pdf", "account"), null);
});
