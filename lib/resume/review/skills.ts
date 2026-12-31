import type { Line } from "./index.ts";

const category = /^(?:(?:programming )?languages|tools|frameworks|libraries|databases|platforms|technologies|other)$/i;
const sectionNoun =
  /\b(?:activities|achievements|awards|clubs|experience|extracurriculars|hobbies|honou?rs|interests|involvement|languages|publications|references|community service|volunteering)$/i;

function isCategory(text: string) {
  if (text.length > 50) return false;
  const names = text.replace(/:$/, "").split(/\s*(?:&|\/|\band\b)\s*/i);
  return (
    (names.length > 1 || text.endsWith(":") || /^programming languages$/i.test(text)) &&
    names.every((name) => category.test(name))
  );
}

export function followsSkills(title: string, text: string) {
  const inline = title.length < text.length;
  if (title.length > 50 || isCategory(inline ? title + ":" : title)) return false;
  if (!/^[\p{L}][\p{L} &/-]*$/u.test(title)) return false;
  // Short acronyms can be a skill on their own, and inline labels often name a group of skills.
  if (sectionNoun.test(title)) return true;
  if (inline) return text.endsWith(":");
  return title.includes(" & ") || (/^[A-Z]+(?: [A-Z]+)+$/.test(title) && /[A-Z]{5}/.test(title));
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

const maxLength = 48;
const closing = new Map([["(", ")"], ["[", "]"], ["{", "}"]]);
const rowStart = /^(?:[-•▪●*]\s*|[\p{L}\d &/.-]{1,40}:\s*)/u;

// An unmatched opener must not swallow later rows. A valid skill can span at most maxLength characters.
function closesWithinSkill(lines: Line[], row: number, tail: string, open: string, close: string) {
  while (tail.length < maxLength && row + 1 < lines.length) {
    const next = lines[++row].text;
    if (rowStart.test(next) || isCategory(next)) break;
    tail += " " + next.slice(0, maxLength);
  }
  let depth = 1;
  for (const char of tail.slice(0, maxLength)) {
    if (char === open) depth++;
    if (char === close) depth--;
    if (!depth) return true;
  }
  return false;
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

  for (const [row, { text, id }] of lines.entries()) {
    if (/^(?:technical )?skills(?: & tools)?:?$|^technologies:?$/i.test(text) || isCategory(text)) {
      finish();
      continue;
    }
    const values = text.replace(/^[-•▪●*]\s*/, "").replace(rowStart, "");
    if (values !== text || (!brackets.length && !continuesSkill(item, values))) finish();
    if (item) item += " ";
    for (let pos = 0; pos < values.length; pos++) {
      const char = values[pos];
      const close = closing.get(char);
      if (close && closesWithinSkill(lines, row, values.slice(pos + 1, pos + maxLength), char, close))
        brackets.push(close);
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
