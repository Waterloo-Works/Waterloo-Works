import type { Line } from "./index.ts";

const month =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
export const dateToken = "(?:" + month + "\\.?\\s+|\\d{1,2}/)?(?:19|20)\\d{2}";
export const span = new RegExp(
  "\\b(" + dateToken + ")\\s*(?:[-–—]|to)\\s*(" + dateToken + "|present|current|now)\\b",
  "i",
);
export const openStart = new RegExp("\\b" + dateToken + "\\s*(?:[-–—]|to\\b)\\s*(?:date\\b|$|[|•·・])", "i");

const rangeEnd = new RegExp("^[-–—]\\s*(" + dateToken + ")\\b", "i");
const lastDate = new RegExp("\\b" + dateToken + "$", "i");
const yearOf = (date: string) => Number(date.slice(-4));

// A year alone has no month: NaN, which is neither before nor after another month.
function monthOf(date: string) {
  const at = "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(date.slice(0, 3).toLowerCase());
  return at < 0 ? Number(/^\d+(?=\/)/.exec(date)?.[0]) : at / 3 + 1;
}

// A range cannot end before it starts, so a dash that leads to an earlier date is a bullet.
function startsBullet(text: string, next: string) {
  const end = rangeEnd.exec(next)?.[1];
  const start = lastDate.exec(text)?.[0];
  return !!end && !!start && endsEarlier(start, end);
}

function endsEarlier(start: string, end: string) {
  const years = yearOf(end) - yearOf(start);
  return years < 0 || (years === 0 && monthOf(end) < monthOf(start));
}

// A range or label can wrap. A match starting on the next line belongs to that line instead.
export function educationDate(pattern: RegExp, line: Line, next?: Line) {
  const { text, id } = line;
  const wraps = next?.id === id + 1 && !startsBullet(text, next.text);
  const match = pattern.exec(wraps ? text + " " + next.text : text);
  if (!match || match.index >= text.length) return;
  const ids = match.index + match[0].length > text.length ? [id, id + 1] : [id];
  return { match, ids };
}

export const workMode = /^(?:remote|hybrid|on-?site)$/i;
const cityRegion = /^(?:\p{Lu}[\p{L}.’'-]* ){0,3}\p{Lu}[\p{L}.’'-]*,\s*[A-Z]{2}$/u;

// A location can share the date row. Other words after a year can start an achievement instead.
function endsDateRow(date: RegExpExecArray) {
  const tail = date.input.slice(date.index + date[0].length);
  if (!tail) return true;
  const column = /^\s*[|•·・]\s*([^|•·・]+)$/.exec(tail);
  return !!column && (workMode.test(column[1]) || cityRegion.test(column[1]));
}

export function wrappedJobDate(text: string, next?: string) {
  if (!next || span.test(next)) return;
  const joined = text + " " + next;
  const date = span.exec(joined);
  if (!date || date.index >= text.length || date.index + date[0].length <= text.length) return;
  if (endsDateRow(date) && !endsEarlier(date[1], date[2])) return joined;
}

export function yearBullet(date: RegExpExecArray) {
  return /^[-–—•*▪●]\s*\d{4}\b/.test(date.input) && !endsDateRow(date);
}

// A date in its own column or with a month is a start, but a year can be part of a name ("Studio 2024").
export function unfinishedDate(text: string) {
  if (span.test(text)) return false;
  const date = lastDate.exec(text);
  if (!date) return openStart.test(text);
  return date[0].length > 4 || date.index === 0 || /[-–—|•·・]\s*$/.test(text.slice(0, date.index));
}

// Read upwards so "2022 –" cannot take "2024" from "2024" above "– Present".
// Collapse only the wrap for layout, keeping gaps between sections and both original lines for evidence.
export function jobRows(lines: Line[]) {
  const rows: Line[] = [];
  const sources = new Map<number, number[]>();
  let folded = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    const above = lines[i - 1];
    const id = line.id + folded;
    const joined = above?.id === line.id - 1 && wrappedJobDate(above.text, line.text);
    if (joined) {
      rows.push({ ...above, id, text: joined });
      sources.set(id, [above.id, line.id]);
      folded++;
      i--;
    } else {
      rows.push({ ...line, id });
      sources.set(id, [line.id]);
    }
  }
  return { rows: rows.reverse(), originalIds: (ids: number[]) => ids.flatMap((id) => sources.get(id)!) };
}
