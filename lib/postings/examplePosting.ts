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

// A real role can share the example city, pay or title. These values would publish the template itself.
const exampleText = ["company", "companyUrl", "contactUrl", "notes"] as const;

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

// Compare trimmed text. A trailing space must not survive the server trim and save the example.
type PreparedPosting = { error: string } | { fields: {
  company: string; companyUrl: string; position: string; location: string; employmentType: string;
  contact: string; contactUrl: string; salaryMin: string; salaryMax: string; notes: string;
} };

export function preparePosting(raw: Record<string, unknown>, mode: "create" | "edit"): PreparedPosting {
  const fields = {
    company: text(raw.company),
    companyUrl: text(raw.companyUrl),
    position: text(raw.position),
    location: text(raw.location),
    employmentType: text(raw.employmentType),
    contact: text(raw.contact),
    contactUrl: text(raw.contactUrl),
    salaryMin: text(raw.salaryMin),
    salaryMax: text(raw.salaryMax),
    notes: text(raw.notes),
  };
  if (mode === "create" && exampleText.some(key => fields[key] !== "" && fields[key] === examplePosting[key])) {
    return { error: "Replace the example with your role." };
  }
  return { fields };
}
