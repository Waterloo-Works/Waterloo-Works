// Intent: WAW-286 profile audit. Saved top skills, a lone graduation year and a lone salary stay on the profile, evening dates use the Toronto day, and the profile is masked from replay.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "../loadTsx.ts";

const saved = {
  completionScore: 0, resumeUrl: null as string | null, resumeFileName: null, resumeUploadedAt: null as string | null,
  headline: null, location: null, openToRemote: false, openToRelocation: false,
  currentRole: null, yearsOfExperience: null, experienceSummary: null, skills: [] as string[], primarySkills: [] as string[],
  degree: null, school: null, graduationYear: null as number | null, desiredRoles: [] as string[], desiredLocations: [] as string[],
  employmentTypes: [] as string[], minSalary: null as number | null, maxSalary: null as number | null,
  linkedinUrl: null, githubUrl: null, portfolioUrl: null, personalWebsite: null,
};

let row = saved;
loaded["@/utils/supabase/server"] = { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "student" } } }) } }) };
loaded["@/utils/prisma"] = { prisma: { userProfile: { findUnique: async () => row } } };

function text(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

async function profile() {
  const { default: ProfilePage } = load<{ default: () => Promise<ReactElement> }>("@/app/(shell)/profile/page");
  return renderToStaticMarkup(await ProfilePage());
}

test("top skills, a lone graduation year and a lone zero salary stay visible, and an empty profile has no empty sections", async () => {
  row = { ...saved, skills: ["Rust", "Go"], primarySkills: ["Rust"], graduationYear: 2026, minSalary: 0 };
  const html = await profile();
  const shown = text(html);
  assert.match(shown, /Top skills Rust/);
  assert.match(shown, /Skills Rust Go/);
  assert.equal(shown.match(/Rust/g)?.length, 2);
  assert.match(shown, /Graduation year 2026/);
  assert.equal(shown.includes("Degree"), false);
  assert.match(shown, /Salary From \$0/);
  assert.equal(shown.includes("Roles"), false);
  assert.match(html, /class="[^"]*ph-no-capture[^"]*ph-mask/);
  assert.match(html, /data-private/);

  row = saved;
  const empty = text(await profile());
  assert.equal(empty.includes("Top skills"), false);
  assert.equal(empty.includes("Graduation year"), false);
  assert.equal(empty.includes("Salary"), false);
});

test("an evening upload uses the Toronto calendar day in summer and winter", async () => {
  row = { ...saved, resumeUrl: "student/1-Engineering.pdf", resumeFileName: "Engineering.pdf", resumeUploadedAt: "2026-12-31T04:30:00.000Z" };
  assert.match(text(await profile()), /Uploaded Dec 30, 2026/);
  row = { ...row, resumeUploadedAt: "2026-07-07T03:59:59.000Z" };
  assert.match(text(await profile()), /Uploaded Jul 6, 2026/);
});

test("an evening submission uses the Toronto calendar day", async () => {
  const quiet = () => null;
  loaded["@/components/FaviconImage"] = { __esModule: true, default: quiet };
  loaded["@/components/JobAttachmentLinks"] = { __esModule: true, JobAttachmentLinks: quiet };
  loaded["@/lib/postings/attachments"] = { visibleAttachments: () => [] };
  loaded["@/app/actions/jobs"] = {
    getMyJobs: async () => [{
      id: "job", position: "Firmware engineer", company: "Northfield Robotics", companyUrl: null, companyImageUrl: null,
      employmentType: "FULL_TIME", location: "Waterloo, ON", status: "PENDING", createdAt: new Date("2026-12-31T04:30:00.000Z"),
      attachments: [], contactUrl: null, contact: null, notes: null, reviewer: null, rejectionReason: null,
    }],
  };
  const { default: MyJobs } = load<{ default: () => Promise<ReactElement> }>("@/app/(shell)/my-jobs/page");
  assert.match(text(renderToStaticMarkup(await MyJobs())), /Submitted Dec 30, 2026/);
});
