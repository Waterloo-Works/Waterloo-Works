import { draftLine } from "../../profile/draftText.ts";
import type { Mark } from "./extract.ts";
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
type StartsEntry = (section: string, text: string, listed?: boolean, next?: string) => boolean;

function labelled(text: string) {
  const [label] = text.split(":", 1);
  const key = label.trim().toLowerCase();
  return {
    label: label.trim(),
    rest: text.slice(label.length + 1).trim(),
    named: Object.hasOwn(sections, key) ? sections[key] : undefined,
  };
}

// For files that set every row alike: headings that are never a skill. Only these words may stand in front,
// because "Organizing Hackathons" is a skill.
const sectionOnly =
  /^(?:(?:academic|additional|advanced|completed|current|graduate|key|notable|online|other|professional|related|relevant|selected|technical|undergraduate) )*(?:(?:additional|other) information|affiliations|courses|coursework|hackathons)$/i;
// These can be skills, so they end a list only in capitals that set them apart from it.
const capitalSection = /^(?:training|research)$/i;

type Row = { text: string; page: number; look: string };

const languages = /\blanguages$/i;
const isTitle = (label: string) => label.length <= 50 && /^\p{L}[\p{L} &/-]*$/u.test(label);
const isCapitals = (text: string) => text === text.toUpperCase() && /\p{Lu}/u.test(text);
const isShouted = (text: string) => isCapitals(text) && /\p{Lu}{5}/u.test(text);

// What all rows of a list share, kept row by row because a file can hold thousands. `many` is several skills to a row.
const noRows = { many: true, capitals: true, shouted: false };
function withRow({ many, capitals, shouted }: typeof noRows, row: string) {
  return { many: many && isShortList(row), capitals: capitals && isCapitals(row), shouted: shouted || isShouted(row) };
}

export const joiner = /\s*(?:&|\/|\band\b)\s*/i;

function namesSection(label: string) {
  if (!isTitle(label)) return false;
  return label.split(joiner).some((name) => {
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

// Only these words make a heading here. "Kite Projects" can be an employer.
const plainSection = new RegExp("^(?:(?:academic|additional|campus|co-op|community|freelance|key|leadership|military|other|part[ -]time|" +
  "past|personal|previous|professional|relevant|selected|side|soft|student|summer|teaching|technical|volunteer|work) )*" +
  "(?:certifications|competitions|conferences|employment|extracurricular|history|internships|jobs|languages|leadership|" +
  "memberships|organizations|placements|positions(?: of responsibility)?|presentations|projects|research|roles|scholarships|" +
  "service|skills(?: (?:&|and) [a-z]+)?|teaching|terms|training|work|workshops)$", "i");
// As in "The Chocolate Experience" and "Head of Guest Experience".
const notSection = /^the |\bof\b|\b(?:brand|client|guest|patient) experience$/i;

// Whether a line is only the heading of a section, such as "Volunteer Experience" or "Awards & Honours (continued)".
export function isHeading(text: string) {
  const label = text.replace(/ \(cont[^)]*\)$/i, "");
  return plainSection.test(label) || sectionOnly.test(label) || (namesSection(label) && !notSection.test(label));
}

const lastLook = (row: Row) => row.look.split("; ").at(-1)!;

// How a file sets most of its rows. A heading that looks the same tells nothing about other rows.
function commonLook(rows: Row[]) {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(lastLook(row), (counts.get(lastLook(row)) ?? 0) + 1);
  return [...counts].reduce((most, entry) => (entry[1] > most[1] ? entry : most), ["", 0])[0];
}

// For each row, the last row above it in the same type. A heading can share the type of labels such as
// "Frontend:", so a label says nothing about other rows.
function sameLook(rows: Row[]) {
  const last = new Map<string, number>();
  return rows.map(({ text, look }, id) => {
    const above = last.get(look) ?? -1;
    if (!text.endsWith(":")) last.set(look, id);
    return above;
  });
}

// Whether a file sets a row like its section heading or like the rest of its list, where it tells them apart.
function setLike(rows: Row[], id: number, heading: number, sameAbove: number) {
  const title = rows[heading];
  const [row, next] = rows.slice(id, id + 2);
  if (!title?.look || !row.look || labelled(row.text).rest) return;
  // "Frontend:" under "Skills", or "Frontend" under "SKILLS", can be a group label in the heading's type.
  const isGroup = ({ text }: Row) =>
    (text.endsWith(":") && !title.text.endsWith(":")) || (isCapitals(title.text) && !isCapitals(text));
  const first = rows[heading + 1];
  if ([first.look, lastLook(first)].includes(title.look) && !isGroup(first)) return;
  if (row.look === title.look) return isGroup(row) ? undefined : "heading";
  if (sameAbove > heading || (next?.look === row.look && !next.text.endsWith(":"))) return "text";
}

// A heading and a skill can read alike, such as "Languages" or "PUBLIC SPEAKING". How the file sets the row
// settles which. Where that tells nothing, the rows around it do: a heading has a list above it and
// introduces something other than more of that list.
function endsSkills(
  texts: string[],
  id: number,
  opener: number,
  list: typeof noRows,
  set: ReturnType<typeof setLike>,
  startsEntry: StartsEntry,
) {
  const text = texts[id];
  const { label, rest } = labelled(text);
  if (/\bskills$/i.test(label) || isCategory(rest ? label + ":" : text)) return false;
  // "Skills (continued)", "Tools" or a skill in bold can look like a heading too.
  if (set === "heading" && !languages.test(label))
    return !/\bskills\b/i.test(label) && !isCategory(label + ":") && !hasTechnology(text) && !isMostlyTechnologies(text);
  if (!isTitle(label)) return false;
  const below = texts.slice(id + 1, id + 4);
  const end = below.findIndex((row) => {
    const next = labelled(row);
    return next.named || languages.test(next.label) || startsSection(row);
  });
  if (end >= 0) below.length = end;
  if (languages.test(label)) return !rest && !below.some(hasTechnology);
  // Where a file writes "Skills: Python", "Coursework: Statistics" is a section too, not a group in the list.
  const inline = !!labelled(texts[opener]).rest;
  if (sectionOnly.test(label)) return !rest || inline;
  if (set === "text") return namesSection(label);
  if (startsSection(text)) return !hasTechnology(rest);

  if (rest || !below.length || list === noRows) return false;
  const [next] = below;
  // Capitals set a row apart, unless the list is in them with one skill to a row.
  const alike = !list.many && list.capitals && isCapitals(next);
  if (capitalSection.test(label) && isCapitals(label)) return !alike;
  if (namesSkill(label)) return false;
  const capitals = isShouted(label) && label.includes(" ");
  const pair = label.includes(" & ") && !isCapitals(label);
  // Under "Skills" without a colon, "Frontend:" is a group in the list.
  const colon = text.endsWith(":") && texts[opener].includes(":");
  if ((capitals || pair || colon) && startsEntry("Experience", next)) return true;
  // "SQL" is in capitals anyway, so a list of such names is no sign that "STUDENT GOVERNMENT" belongs to it.
  // A hyphen or slash is as likely a skill's: "CI/CD PIPELINES". Courses can name a technology: "Java, Linear Algebra".
  if (capitals && !(alike && list.shouted) && /^[A-Z]+( (& )?[A-Z]+)+$/.test(label))
    return (list.many && !isShortList(next)) || !isMostlyTechnologies(next);
  if (below.some(hasTechnology)) return false;
  const above = texts.slice(Math.max(opener + 1, id - 3), id);
  return (colon || (pair && above.every(isShortList))) && !isShortList(next);
}

// For each line, whether another dated job comes before the next heading.
function jobsBelow(texts: string[], startsEntry: StartsEntry) {
  const below: boolean[] = [];
  let found = false;
  for (let id = texts.length - 1; id >= 0; id--) {
    below[id] = found;
    const { label, rest, named } = labelled(texts[id]);
    if (rest ? withEntries.has(named ?? "") : named || namesSection(label)) found = false;
    else if (!named && startsEntry("Experience", texts[id], false, texts[id + 1])) found = true;
  }
  return below;
}

function rowsOf(source: string, page: number, marks: Mark[] = []): Row[] {
  let next = 0;
  return [...source.matchAll(/[^\r\n]+/g)]
    .map(({ 0: raw, index }) => {
      const looks = new Set<string>();
      for (; marks[next]?.at < index + raw.length; next++) looks.add(marks[next].look);
      const text = draftLine(raw.normalize("NFKC").replace(/\s+/g, " ")).trim();
      return { page, text, look: [...looks].join("; ") };
    })
    .filter((row) => row.text);
}

export function linesOf(pages: string[], startsEntry: StartsEntry, marks: Mark[][] = []) {
  const rows = pages.flatMap((source, i) => rowsOf(source, i + 1, marks[i]));
  const texts = rows.map((row) => row.text);
  const common = commonLook(rows);
  const sameAbove = sameLook(rows);
  const jobBelow = jobsBelow(texts, startsEntry);
  let section = "Contact";
  let opener = -1;
  let list = noRows;
  // The last section heading that has a row and a look of its own.
  let heading = -1;
  // A labelled line can interrupt a section. Only at the row `until` can that section go on.
  let outer = "";
  let until = -1;

  const ends = (id: number) =>
    endsSkills(texts, id, opener, list, setLike(rows, id, heading, sameAbove[id]), startsEntry);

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
    if (section === "Education" ? /\b(?:19|20)\d{2}\b/.test(text) : startsEntry(section, text, false, texts[id + 1])) return false;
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

  // Under a job, school or project, "Awards: Dean's list" describes the entry above it.
  function opens({ label, rest, named = "" }: ReturnType<typeof labelled>) {
    if (!rest || withEntries.has(named)) return true;
    if (named !== "Skills") return !withEntries.has(section) && section !== "Skills";
    // A project's or job's technology list is evidence of use, not a new list of proficiencies.
    return !/^technologies$/i.test(label) || !["Projects", "Experience"].includes(section);
  }

  return rows.map(({ text, page }, id): Line => {
    if (id > opener + 1) list = withRow(list, texts[id - 1]);
    if (id < until) return { id, text, page, section };
    if (id === until && resumes(text)) section = outer;
    const row = labelled(text);
    if (row.named && opens(row)) {
      const next = row.named === "Skills" && row.rest && withEntries.has(section) ? entryAfter(id) : undefined;
      if (next) [outer, until] = [section, next];
      else [opener, list] = [id, row.rest ? withRow(noRows, row.rest) : noRows];
      if (!row.rest && row.named !== section) heading = rows[id].look === common ? -1 : id;
      section = row.named;
    } else if (section === "Skills" && (row.named || ends(id))) {
      if (row.rest) [outer, until] = [section, id + 1];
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
