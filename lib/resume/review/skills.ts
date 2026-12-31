import type { Line } from "./index.ts";

const category =
  /^(?:programming languages:?|(?:languages|tools|frameworks|libraries|databases|platforms|technologies|other):)$/i;
const sectionNoun =
  /\b(?:activities|achievements|awards|clubs|experience|extracurriculars|hobbies|honou?rs|interests|involvement|languages|publications|references|service|volunteering)$/i;

export function followsSkills(text: string) {
  if (text.length > 50 || category.test(text)) return false;
  const title = text.replace(/:$/, "");
  if (!/^[\p{L}][\p{L} &/-]*$/u.test(title)) return false;
  // A single capitalized word can itself be a skill, as can phrases like Machine Learning.
  return (
    text.endsWith(":") ||
    sectionNoun.test(title) ||
    title.includes(" & ") ||
    /^[A-Z]{4,}(?: [A-Z]+)+$/.test(title)
  );
}

function continuesSkill(left: string, right: string) {
  if (!left) return false;
  // Keep independent rows separate unless a connector, qualifier or unfinished name crosses the break.
  return (
    /(?:\b(?:on|for|of|with|in|and)|[&/])$/i.test(left) ||
    /^(?:[([{&/]|(?:on|for|of|with|in|and)\s)/i.test(right) ||
    /^(?:Google|Microsoft|Adobe|Amazon(?: Web)?)$/i.test(left) ||
    /^(?:Visual Studio(?: Code)?|Power BI|Machine Learning)(?:$|[,;|•·・])/i.test(left + " " + right)
  );
}

export function listedSkills(lines: Line[]) {
  const skills: string[] = [];
  const ids = new Set<number>();
  const seen = new Set<string>();
  let item = "";
  let depth = 0;
  const sources = new Set<number>();
  function finish() {
    const name = item.trim();
    if (name && name.length <= 48 && !seen.has(name.toLowerCase()) && skills.length < 100) {
      seen.add(name.toLowerCase());
      skills.push(name);
      for (const id of sources) ids.add(id);
    }
    item = "";
    depth = 0;
    sources.clear();
  }

  for (const { text, id } of lines) {
    if (/^(?:technical )?skills(?: & tools)?:?$|^technologies:?$/i.test(text) || category.test(text)) {
      finish();
      continue;
    }
    const values = text.replace(/^[-•▪●*]\s*/, "").replace(/^[\p{L}\d &/.-]{1,40}:\s*/u, "");
    if (values !== text || (!depth && !continuesSkill(item, values))) finish();
    if (item) item += " ";
    for (const char of values) {
      if ("([{".includes(char)) depth++;
      if (")]}".includes(char) && depth) depth--;
      if (!depth && /[,;|•·・]/.test(char)) finish();
      else if (item || char !== " ") {
        item += char;
        sources.add(id);
      }
    }
  }
  finish();
  return { skills, ids };
}
