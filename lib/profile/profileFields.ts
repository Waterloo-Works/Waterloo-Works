import { z } from "zod";
import { lineLimit, summaryLimit, urlLimit } from "./draftText.ts";

const singleLine = z.string().regex(/^[^\p{Cc}]*$/u);
const shortText = singleLine.max(lineLimit).nullable().optional();
const list = z.array(singleLine.max(lineLimit)).max(200).optional();
const summary = z.string().max(summaryLimit).regex(/^(?:[^\p{Cc}]|[\r\n\t])*$/u);
// The limit comes first: int() refuses unsafe integers itself and would report its own, far larger limit.
const integer = z.number().max(2_147_483_647).int().min(0).nullable().optional();
const website = singleLine
  .max(urlLimit)
  .refine((value) => {
    if (value === "") return true;
    try {
      const url = new URL(value);
      return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
    } catch {
      return false;
    }
  })
  .nullable()
  .optional();

export const profileFields = z
  .object({
    headline: shortText,
    location: shortText,
    openToRemote: z.boolean().optional(),
    openToRelocation: z.boolean().optional(),
    currentRole: shortText,
    yearsOfExperience: integer,
    experienceSummary: summary.nullable().optional(),
    skills: list,
    primarySkills: list,
    degree: shortText,
    school: shortText,
    graduationYear: integer,
    desiredRoles: list,
    desiredLocations: list,
    employmentTypes: z
      .array(z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERNSHIP", "OTHER"]))
      .max(5)
      .optional(),
    minSalary: integer,
    maxSalary: integer,
    // Directory visibility is handled separately after both address checks.
    isSearchable: z.boolean().optional(),
    linkedinUrl: website,
    githubUrl: website,
    portfolioUrl: website,
    personalWebsite: website,
  })
  .strict();

export function profileFieldError(error: z.ZodError) {
  const issue = error.issues[0];
  const [field, index] = issue.path;
  if (typeof field !== "string") return { error: "Check your profile details." };
  if (issue.code === "too_big") {
    const limit = issue.maximum.toLocaleString("en-US");
    if (issue.origin === "array") return { field, error: `Keep at most ${limit} entries.` };
    if (issue.origin === "number") return { field, error: `Enter a number up to ${limit}.` };
    const entry = typeof index === "number" ? ` for entry ${index + 1}` : "";
    return { field, error: `Use at most ${limit} characters${entry}.` };
  }
  if (issue.code === "invalid_format") return { field, error: "Remove hidden control characters." };
  if (issue.code === "custom") return { field, error: "Use an http or https link without a username or password." };
  return { field, error: "Check this value." };
}

export function calculateCompletionScore(data: Record<string, unknown>): number {
  const weights = {
    headline: 8,
    location: 3,
    resumeUrl: 15,
    currentRole: 10,
    yearsOfExperience: 5,
    experienceSummary: 12,
    skills: 15,
    primarySkills: 10,
    degree: 8,
    school: 5,
    desiredRoles: 5,
    desiredLocations: 2,
    portfolioUrl: 2,
  };
  const score = Object.entries(weights).reduce((total, [field, weight]) => {
    const value = data[field];
    const answered = Array.isArray(value) ? value.length > 0 : value === 0 || Boolean(value);
    return answered ? total + weight : total;
  }, 0);
  return Math.min(score, 100);
}
