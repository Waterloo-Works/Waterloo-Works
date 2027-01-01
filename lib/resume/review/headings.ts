import { draftLine } from "../../profile/draftText.ts";
import type { Line } from "./index.ts";
import { hasTechnology, isCategory, isMostlyTechnologies, isShortList, namesSkill } from "./skills.ts";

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

// `listed` says the text is a row of several names, where "MS Excel" is no degree.
type StartsEntry = (section: string, text: string, listed?: boolean) => boolean;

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
const isShouted = (text: string) => isCapitals(text) && /\p{Lu}{5}/u.test(text);

function namesSection(label: string) {
  if (!isTitle(label)) return false;
  return label.split(/\s*(?:&|\/|\band\b)\s*/i).some((name) => {
    const { named } = labelled(name);
    // Leadership is also a skill, so beside another word it does not prove a section.
    return sectionNoun.test(name) || (!!named && !["Skills", "Leadership"].includes(named));
  });
}

// Set like a heading, a row needs only to hold a section's name: "AWS CERTIFICATIONS", "Side Projects:".
// In plain type it can be a skill, such as "Managing Projects".
function startsSection(text: string) {
  const { label, rest } = labelled(text);
  const styled = !rest && (isCapitals(label) || label.includes(" & ") || text.endsWith(":"));
  return namesSection(label) || (styled && /\b(?:certifications|projects)\b/i.test(label));
}

// A heading and a skill can read alike, such as "Languages" or "SPRING BOOT". The rows around it
// settle which: a heading has a list above it and introduces something other than more of that list.
function endsSkills(texts: string[], id: number, opener: number, startsEntry: StartsEntry) {
  const text = texts[id];
  const { label, rest } = labelled(text);
  if (!isTitle(label) || /\bskills$/i.test(label) || isCategory(rest ? label + ":" : text)) return false;
  const above = texts.slice(Math.max(opener + 1, id - 3), id);
  const below = texts.slice(id + 1, id + 4);
  const end = below.findIndex((row) => {
    const next = labelled(row);
    return next.named || languages.test(next.label) || startsSection(row);
  });
  if (end >= 0) below.length = end;
  if (languages.test(label)) return !rest && !below.some(hasTechnology);
  if (startsSection(text)) return !hasTechnology(rest);

  if (rest || namesSkill(label) || !below.length || (!above.length && !labelled(texts[opener]).rest)) return false;
  const [next] = below;
  const capitals = isShouted(label) && label.includes(" ");
  const pair = label.includes(" & ") && !isCapitals(label);
  // Under "Skills" without a colon, "Frontend:" is a group in the list.
  const colon = text.endsWith(":") && texts[opener].includes(":");
  if ((capitals || pair || colon) && startsEntry("Experience", next)) return true;
  // Capitals set a row apart, unless the list is in them with one skill to a row. "SQL" is in capitals
  // anyway, so it is no sign of that.
  const list = [labelled(texts[opener]).rest, ...texts.slice(opener + 1, id)].filter(Boolean);
  const manyPerRow = list.every(isShortList);
  const alike = !manyPerRow && isCapitals(next) && list.every(isCapitals) && list.some(isShouted);
  // Courses can name a technology too, as in "Java, Linear Algebra".
  if (capitals && !alike) return (manyPerRow && !isShortList(next)) || !isMostlyTechnologies(next);
  if (below.some(hasTechnology)) return false;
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
  // A labelled line can interrupt a section. Only at the row `until` can that section go on.
  let outer = "";
  let until = -1;

  function resumes(text: string) {
    if (outer !== "Skills") return true;
    const { label, rest } = labelled(text);
    if (startsEntry("Experience", text)) return false;
    return hasTechnology(text) || (isCategory(rest ? label + ":" : text) && !languages.test(label));
  }

  // Whether a row is more of the "Skills: ..." line above it, inside a job or school.
  function wraps(id: number) {
    const text = texts[id] ?? "";
    const { named, rest } = labelled(text);
    if (named || !text) return named === "Skills" && !!rest;
    if (section === "Education" ? /\b(?:19|20)\d{2}\b/.test(text) : startsEntry(section, text)) return false;
    if (texts[id - 1].endsWith(",")) return true;
    // Under a job, a row such as "Designer, Fern Labs" can be the next job, so only a technology proves more skills.
    return section === "Education" ? isShortList(text) && !startsEntry(section, text, true) : hasTechnology(text);
  }

  // The row after a job's or school's own skills, if another job or the rest of the school follows them.
  function entryAfter(id: number) {
    let next = id + 1;
    while (wraps(next)) next++;
    if (section === "Experience" ? jobBelow[id] : startsEntry(section, texts[next] ?? "")) return next;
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
    if (id < until) return { id, text, page, section };
    if (id === until && resumes(text)) section = outer;
    const row = labelled(text);
    if (row.named && opens(row)) {
      const next = row.named === "Skills" && row.rest && withEntries.has(section) ? entryAfter(id) : undefined;
      if (next) {
        outer = section;
        until = next;
      } else opener = id;
      section = row.named;
    } else if (section === "Skills" && (row.named || endsSkills(texts, id, opener, startsEntry))) {
      if (row.rest) {
        outer = section;
        until = id + 1;
      }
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
