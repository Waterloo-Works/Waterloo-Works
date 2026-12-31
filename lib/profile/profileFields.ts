import { z } from "zod";

const singleLine = z.string().regex(/^[^\p{Cc}]*$/u);
const shortText = singleLine.max(300).nullable().optional();
const list = z.array(singleLine.max(300)).max(200).optional();
const summary = z.string().max(20_000).regex(/^(?:[^\p{Cc}]|[\r\n\t])*$/u);
const integer = z.number().int().min(0).max(2_147_483_647).nullable().optional();
const website = singleLine
  .max(2048)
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
