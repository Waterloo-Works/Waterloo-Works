// Intent: 0 years of experience is an answer. It counts towards a complete profile and shows with its label.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "../loadTsx.ts";
import { calculateCompletionScore } from "./profileFields.ts";

const saved = {
  completionScore: 0, resumeUrl: null, headline: null, location: null, openToRemote: false, openToRelocation: false,
  currentRole: null, yearsOfExperience: null as number | null, experienceSummary: null, skills: [], primarySkills: [] as string[], degree: null, school: null,
  graduationYear: null, desiredRoles: [], desiredLocations: [], employmentTypes: [], minSalary: null, maxSalary: null,
  linkedinUrl: null, githubUrl: null, portfolioUrl: null, personalWebsite: null,
};

let row = saved;
loaded["@/utils/supabase/server"] = { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "student" } } }) } }) };
loaded["@/utils/prisma"] = { prisma: { userProfile: { findUnique: async () => row } } };

async function experience(yearsOfExperience: number | null) {
  row = { ...saved, yearsOfExperience };
  const { default: ProfilePage } = load<{ default: () => Promise<ReactElement> }>("@/app/(shell)/profile/page");
  const html = renderToStaticMarkup(await ProfilePage());
  return html.match(/<h2[^>]*>Experience<\/h2>(.*?)<\/section>/)?.[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

test("0 years counts as an answer, and no answer does not", () => {
  assert.equal(calculateCompletionScore({ yearsOfExperience: 0 }), 5);
  assert.equal(calculateCompletionScore({ yearsOfExperience: null }), 0);
});

test("the profile shows 0 years with its label when nothing else about experience is filled in", async () => {
  assert.equal(await experience(0), "Years of experience 0");
  assert.equal(await experience(null), undefined);
});
