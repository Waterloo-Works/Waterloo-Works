import { draftLine } from "../../profile/draftText.ts";
import type { Line } from "./index.ts";
import { hasTechnology, isCategory, isShortList } from "./skills.ts";

const sections: Record<string, string> = {
  "work experience": "Experience",
  "professional experience": "Experience",
  "relevant experience": "Experience",
  "work history": "Experience",
  employment: "Experience",
  experience: "Experience",
  education: "Education",
  "academic background": "Education",
  "technical skills": "Skills",
  "skills & tools": "Skills",
  technologies: "Skills",
  skills: "Skills",
  "personal projects": "Projects",
  projects: "Projects",
  interests: "Interests",
  summary: "Summary",
  "professional summary": "Summary",
  awards: "Awards",
  certifications: "Certifications",
  leadership: "Leadership",
  volunteering: "Volunteering",
};

// Sections read into jobs, schools and projects.
const withEntries = new Set(["Experience", "Education", "Projects"]);
// User and customer experience are fields of work, not a person's history.
const sectionNoun =
  /(?<!\b(?:user|customer) )\b(?:activities|achievements|awards|clubs|experience|extracurriculars|hobbies|honou?rs|interests|involvement|publications|references|community service|volunteering)$/i;

type StartsEntry = (section: string, text: string) => boolean;

function labelled(text: string) {
  const [label] = text.split(":", 1);
  const key = label.trim().toLowerCase();
  return {
    label: label.trim(),
    rest: text.slice(label.length + 1).trim(),
    named: Object.hasOwn(sections, key) ? sections[key] : undefined,
  };
}

const languages = /\blanguages$/i;
const isTitle = (label: string) => label.length <= 50 && /^\p{L}[\p{L} &/-]*$/u.test(label);
const isCapitals = (text: string) => text === text.toUpperCase() && /\p{Lu}/u.test(text);

function namesSection(label: string) {
  if (!isTitle(label)) return false;
  return label.split(/\s*(?:&|\/|\band\b)\s*/i).some((name) => {
    const { named } = labelled(name);
    // Leadership is also a skill, so beside another word it does not prove a section.
    return sectionNoun.test(name) || (!!named && !["Skills", "Leadership"].includes(named));
  });
}

// A heading and a skill can read alike, such as "Languages" or "REACT NATIVE". The rows around it
// settle which: a heading has a list above it and introduces something other than more of that list.
function endsSkills(texts: string[], id: number, opener: number, startsEntry: StartsEntry) {
  const text = texts[id];
  const { label, rest } = labelled(text);
  if (!isTitle(label) || /\bskills$/i.test(label) || isCategory(rest ? label + ":" : text)) return false;
  const above = texts.slice(Math.max(opener + 1, id - 3), id);
  const below = texts.slice(id + 1, id + 4);
  const end = below.findIndex((row) => {
    const next = labelled(row);
    return next.named || languages.test(next.label) || namesSection(next.label);
  });
  if (end >= 0) below.length = end;
  if (languages.test(label)) return !rest && !below.some(hasTechnology);
  if (namesSection(label)) return !hasTechnology(rest);

  if (rest || !below.length || (!above.length && !labelled(texts[opener]).rest)) return false;
  const [next] = below;
  const capitals = isCapitals(label) && label.includes(" ") && /\p{Lu}{5}/u.test(label);
  const pair = label.includes(" & ") && !isCapitals(label);
  // Under "Skills" without a colon, "Frontend:" is a group in the list.
  const colon = text.endsWith(":") && texts[opener].includes(":");
  if ((capitals || pair || colon) && startsEntry("Experience", next)) return true;
  if (below.some(hasTechnology)) return false;
  if (capitals && !isCapitals(next)) return true;
  return (colon || (pair && above.every(isShortList))) && !isShortList(next);
}

// For each line, whether another dated job comes before the next heading.
function jobsBelow(texts: string[], startsEntry: StartsEntry) {
  const below: boolean[] = [];
  let found = false;
  for (let id = texts.length - 1; id >= 0; id--) {
    below[id] = found;
    const { label, rest, named } = labelled(texts[id]);
    if (!rest && (named || namesSection(label))) found = false;
    else if (!named && startsEntry("Experience", texts[id])) found = true;
  }
  return below;
}

export function linesOf(pages: string[], startsEntry: StartsEntry) {
  const rows = pages.flatMap((source, i) =>
    source
      .split(/\r\n?|\n/)
      .map((raw) => ({ page: i + 1, text: draftLine(raw.normalize("NFKC").replace(/\s+/g, " ")).trim() }))
      .filter((row) => row.text),
  );
  const texts = rows.map((row) => row.text);
  const jobBelow = jobsBelow(texts, startsEntry);
  let section = "Contact";
  let opener = -1;
  // The section to go back to when a labelled line only interrupts it.
  let outer = "";

  function returns(text: string) {
    const { label, named } = labelled(text);
    const dated = startsEntry("Experience", text);
    if (outer === "Education") return startsEntry(outer, text);
    if (outer === "Experience") return dated || (named !== "Skills" && !hasTechnology(text));
    return !dated && (hasTechnology(text) || (isCategory(label + ":") && !/languages$/i.test(label)));
  }

  // Under a heading of its own, a labelled line describes the entry above it: "Awards: Dean's list".
  // Where a file puts headings beside their text, the same line opens a section.
  function opens({ label, rest, named = "" }: ReturnType<typeof labelled>) {
    if (!rest) return true;
    // A project's or job's technology list is evidence of use, not a new list of proficiencies.
    if (named === "Skills")
      return !/^technologies$/i.test(label) || !["Projects", "Experience"].includes(section);
    if (!withEntries.has(named)) return !withEntries.has(section) && section !== "Skills";
    return !withEntries.has(section) || !!labelled(texts[opener]).rest || startsEntry(named, rest);
  }

  return rows.map(({ text, page }, id): Line => {
    const row = labelled(text);
    if (outer && returns(text)) {
      section = outer;
      outer = "";
    }
    if (row.named && opens(row)) {
      const entryBelow =
        section === "Experience" ? jobBelow[id] : section === "Education" && startsEntry(section, texts[id + 1] ?? "");
      const forOneEntry = row.named === "Skills" && !!row.rest && entryBelow;
      outer = forOneEntry ? section : "";
      if (!forOneEntry) opener = id;
      section = row.named;
    } else if (section === "Skills" && (row.named || endsSkills(texts, id, opener, startsEntry))) {
      outer = row.rest ? section : "";
      section = row.named ?? row.label;
    }
    return { id, text, page, section };
  });
}

// A label for another section, such as "Awards: Dean's list" under a school, holds no job, school or project.
export function describesEntry(line: Line) {
  const { rest, named } = labelled(line.text);
  return !!rest && !!named && named !== line.section;
}

// Only parsers see the value without its label. Search and source evidence keep the original line.
export function sectionContent(line: Line): Line {
  const { rest, named } = labelled(line.text);
  if (line.section === "Skills" || named !== line.section || !line.text.includes(":")) return line;
  return { ...line, text: rest };
}
