import { draftLine } from "../../profile/draftText.ts";
import { followsSkills } from "./skills.ts";

export type Line = { id: number; text: string; page: number; section: string };
export type Index = Record<string, number[]>;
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

export function linesOf(pages: string[]) {
  const lines: Line[] = [];
  let section = "Contact";
  for (const [page, source] of pages.entries()) {
    for (const raw of source.split(/\r\n?|\n/)) {
      const text = draftLine(raw.normalize("NFKC").replace(/\s+/g, " ")).trim();
      if (!text) continue;
      const title = text.split(":", 1)[0].trim();
      const heading = title.toLowerCase();
      // A project's or job's technology list is evidence of use, not a new list of proficiencies.
      const mentions =
        heading === "technologies" && /:\s*\S/.test(text) && (section === "Projects" || section === "Experience");
      if (!mentions && Object.hasOwn(sections, heading)) section = sections[heading];
      else if (section === "Skills" && followsSkills(title, text)) section = title;
      lines.push({ id: lines.length, text, page: page + 1, section });
    }
  }
  return lines;
}

// Only parsers see the value without its label. Search and source evidence keep the original line.
export function sectionContent(line: Line): Line {
  const colon = line.text.indexOf(":");
  if (colon < 0 || line.section === "Skills") return line;
  const label = line.text.slice(0, colon).trim().toLowerCase();
  if (sections[label] !== line.section) return line;
  return { ...line, text: line.text.slice(colon + 1).trim() };
}

export function terms(text: string) {
  const folded = text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  return [...new Set(folded.match(/[\p{L}\p{N}]+(?:\.[\p{L}\p{N}]+)*(?:\+\+|#|%)?/gu) ?? [])];
}

export function buildIndex(lines: Line[]): Index {
  const index: Index = Object.create(null);
  for (const line of lines) for (const term of terms(line.text)) (index[term] ??= []).push(line.id);
  return index;
}

export function search(index: Index, query: string) {
  const lists = terms(query).map((k) => (Object.hasOwn(index, k) ? index[k] : []));
  const [first, ...rest] = lists.sort((a, b) => a.length - b.length);
  if (!first?.length) return [];
  const sets = rest.map((list) => new Set(list));
  return first.filter((id) => sets.every((set) => set.has(id)));
}
