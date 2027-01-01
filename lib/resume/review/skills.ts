import type { Line } from "./index.ts";
import { isTechnology, namesTechnology } from "./sections.ts";

const category = /^(?:(?:programming )?languages|tools|frameworks|libraries|databases|platforms|technologies|other)$/i;
const compound = /^(?:Visual Studio(?: Code)?|Power BI|Machine Learning|React Native|Spring Boot)(?:$|[,;|•·・])/i;

// "REACT NATIVE" and "MACHINE LEARNING" are skills, however much the capitals look like a heading.
export const namesSkill = (text: string) => compound.test(text) || namesTechnology(text);

export function isCategory(text: string) {
  if (text.length > 50) return false;
  const names = text.replace(/:$/, "").split(/\s*(?:&|\/|\band\b)\s*/i);
  return (
    (names.length > 1 || text.endsWith(":") || /^programming languages$/i.test(text)) &&
    names.every((name) => category.test(name))
  );
}

function continuesSkill(left: string, right: string) {
  if (!left) return false;
  // Keep independent rows separate unless a connector, qualifier or unfinished name crosses the break.
  return (
    /(?:\b(?:on|for|of|with|in|and)|[&/])$/i.test(left) ||
    /^(?:[([{&/]|(?:on|for|of|with|in|and)\s)/i.test(right) ||
    /^(?:Google|Microsoft|Adobe|Amazon(?: Web)?)$/i.test(left) ||
    compound.test(left + " " + right)
  );
}

const maxLength = 48;
const closing = new Map([["(", ")"], ["[", "]"], ["{", "}"]]);

// Pair brackets before splitting. An unmatched opener must not swallow later rows, and a long
// balanced group must reach the length check as one item, never as comma-separated fragments.
function skillRows(lines: Line[]) {
  const pending: { close: string; pos: number; paired: Set<number> }[] = [];
  return lines.map(({ text, id }) => {
    const heading =
      /^(?:(?:technical )?skills(?: & tools)?|technologies|languages):?$/i.test(text) || isCategory(text);
    const values = heading ? "" : text.replace(/^[-•▪●*]\s*/, "").replace(/^[\p{L}\d &/.-]{1,40}:\s*/u, "");
    const start = values !== text;
    if (start) pending.length = 0;
    const paired = new Set<number>();
    for (let pos = 0; pos < values.length; pos++) {
      const close = closing.get(values[pos]);
      const open = pending.at(-1);
      if (close) pending.push({ close, pos, paired });
      else if (open && open.close === values[pos]) {
        open.paired.add(open.pos);
        pending.pop();
      }
    }
    return { id, values, start, paired };
  });
}

export function listedSkills(lines: Line[]) {
  const skills: string[] = [];
  const ids = new Set<number>();
  const seen = new Set<string>();
  let item = "";
  const brackets: string[] = [];
  const sources = new Set<number>();
  function finish() {
    const name = item.trim();
    if (name && name.length <= maxLength && !seen.has(name.toLowerCase()) && skills.length < 100) {
      seen.add(name.toLowerCase());
      skills.push(name);
      for (const id of sources) ids.add(id);
    }
    item = "";
    brackets.length = 0;
    sources.clear();
  }

  for (const { id, values, start, paired } of skillRows(lines)) {
    if (start || (!brackets.length && !continuesSkill(item, values))) finish();
    if (item) item += " ";
    for (let pos = 0; pos < values.length; pos++) {
      const char = values[pos];
      const close = closing.get(char);
      if (close && paired.has(pos)) brackets.push(close);
      else if (brackets.at(-1) === char) brackets.pop();
      if (!brackets.length && /[,;|•·・]/.test(char)) finish();
      else if (item || char !== " ") {
        item += char;
        sources.add(id);
      }
    }
  }
  finish();
  return { skills, ids };
}

const itemsOf = (text: string) => listedSkills([{ id: 0, text, page: 1, section: "Skills" }]).skills;

const isNamed = (item: string) => isTechnology(item.replace(/\s*[([{].*$/, ""));

export const hasTechnology = (text: string) => itemsOf(text).some(isNamed);

export function isMostlyTechnologies(text: string) {
  const items = itemsOf(text);
  return items.filter((item) => isNamed(item) || compound.test(item)).length > items.length / 2;
}

export function isShortList(text: string) {
  const items = itemsOf(text);
  return items.length > 1 && items.every((item) => item.split(" ").length <= 3);
}
