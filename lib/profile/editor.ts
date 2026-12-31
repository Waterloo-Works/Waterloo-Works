import type { UserProfile } from "@prisma/client";
import { draftLine, draftList, draftSummary, draftUrl } from "./draftText.ts";

export function profileDraft(profile: Partial<UserProfile> = {}) {
  return {
    headline: draftLine(profile.headline),
    location: draftLine(profile.location),
    openToRemote: profile.openToRemote ?? true,
    openToRelocation: profile.openToRelocation ?? false,
    resumeUrl: profile.resumeUrl ?? "",
    resumeFileName: profile.resumeFileName ?? "",
    currentRole: draftLine(profile.currentRole),
    yearsOfExperience: profile.yearsOfExperience ?? null,
    experienceSummary: draftSummary(profile.experienceSummary),
    skills: draftList(profile.skills),
    primarySkills: draftList(profile.primarySkills),
    degree: draftLine(profile.degree),
    school: draftLine(profile.school),
    graduationYear: profile.graduationYear ?? null,
    desiredRoles: draftList(profile.desiredRoles),
    desiredLocations: draftList(profile.desiredLocations),
    employmentTypes: profile.employmentTypes ?? [],
    minSalary: profile.minSalary ?? null,
    maxSalary: profile.maxSalary ?? null,
    linkedinUrl: draftUrl(profile.linkedinUrl),
    githubUrl: draftUrl(profile.githubUrl),
    portfolioUrl: draftUrl(profile.portfolioUrl),
    personalWebsite: draftUrl(profile.personalWebsite),
  };
}

export type ProfileDraft = ReturnType<typeof profileDraft>;
const lists = ["skills", "primarySkills", "desiredRoles", "desiredLocations"] as const;
export type ProfileList = (typeof lists)[number];

export function addEntry(entries: string[], input: string) {
  const value = input.trim();
  if (!value || entries.some((entry) => entry.toLowerCase() === value.toLowerCase())) return entries;
  return [...entries, value];
}

export function profileSubmission(draft: ProfileDraft, form: FormData) {
  const { resumeUrl: _url, resumeFileName: _file, ...fields } = draft;
  for (const name of lists) {
    const pending = form.get(name);
    if (typeof pending === "string") fields[name] = addEntry(draft[name], pending);
  }
  return fields;
}

// Text waiting in a chip box is not part of the draft. Comparing the draft
// itself keeps another tab's list, and the box still joins the next save.
export function keepEdits(base: ProfileDraft, draft: ProfileDraft, latest: ProfileDraft) {
  const next = { ...latest };
  const { resumeUrl: _url, resumeFileName: _file, ...fields } = draft;
  for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
    if (JSON.stringify(fields[key]) !== JSON.stringify(base[key])) {
      Object.assign(next, { [key]: draft[key] });
    }
  }
  return next;
}
