import { kinds } from "../listings.ts";

// The posting form has one description. A job draft asks for one task and one qualification, so both sentences live here and stay distinct.
const responsibility = "Write board bring-up tests for the sensor firmware used in field units.";
const requirement = "Coursework or a project in C and embedded debugging on a microcontroller.";

export const examplePosting = {
  company: "Example Labs",
  companyUrl: "https://example.org",
  position: "Firmware Engineering Intern",
  location: "Waterloo, ON",
  employmentType: "INTERNSHIP" as typeof kinds[number],
  contact: "Hardware hiring team",
  contactUrl: "https://example.org/jobs/firmware-intern",
  salaryMin: "$80k",
  salaryMax: "$96k",
  notes: `${responsibility}\n\n${requirement}`,
};

// A real role can share the example city or title. These values would publish the template itself.
const exampleFields = {
  company: "company",
  companyUrl: "website",
  contact: "hiring contact",
  contactUrl: "application link",
  salaryMin: "minimum salary",
  salaryMax: "maximum salary",
  notes: "description",
} as const;

export type ExampleField = keyof typeof exampleFields;

export function exampleLeft(raw: Record<string, unknown>) {
  return (Object.keys(exampleFields) as ExampleField[]).filter(key => {
    // Compare trimmed text so a trailing space cannot survive the server trim and save the example.
    const value = typeof raw[key] === "string" ? raw[key].trim() : "";
    return value !== "" && value === examplePosting[key];
  });
}

export function exampleRefusal(raw: Record<string, unknown>): { field: ExampleField; message: string } | null {
  const left = exampleLeft(raw);
  if (!left.length) return null;
  const names = left.map(key => exampleFields[key]);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return { field: left[0], message: `Replace the example ${list}.` };
}
