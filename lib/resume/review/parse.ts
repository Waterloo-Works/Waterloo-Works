import { linesOf, sectionContent, describesEntry } from "./headings.ts";
import { buildIndex, type Line } from "./index.ts";
import { listedSkills } from "./skills.ts";
import { detailsForJobs, readProjects, skillMentions } from "./sections.ts";
import type { DocumentLink, Mark } from "./extract.ts";

const role =
  /\b(?:engineer|analyst|developer|manager|intern|scientist|designer|consultant|researcher|assistant|specialist|director|lead|founder|associate|architect|coordinator|co-op|technician|writer|officer|president|tutor|representative|administrator)\b/i;
const month =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const dateToken = "(?:" + month + "\\.?\\s+|\\d{1,2}/)?(?:19|20)\\d{2}";
const span = new RegExp(
  "\\b(" + dateToken + ")\\s*(?:[-–—]|to)\\s*(" + dateToken + "|present|current|now)\\b",
  "i",
);
const openStart = new RegExp("\\b" + dateToken + "\\s*(?:[-–—]|to\\b)\\s*(?:date\\b|$|[|•·・])", "i");
const graduation = new RegExp("\\s*(?:expected|graduating|class of)?\\s*" + dateToken + "$", "i");
const statedYear = new RegExp(
  "\\b(?:expected(?: graduation| to graduate)?|graduating|graduation|graduated|class of)" +
    "(?: date)?\\s*[:–—-]?\\s*(?:(?:in|by) )?(?:(?:spring|summer|fall|winter) )?(" + dateToken + ")\\b",
  "i",
);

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
  if (!end || !start) return false;
  const years = yearOf(end) - yearOf(start);
  return years < 0 || (years === 0 && monthOf(end) < monthOf(start));
}

// A range or label can wrap. A match starting on the next line belongs to that line instead.
function educationDate(pattern: RegExp, line: Line, next?: Line) {
  const { text, id } = line;
  const wraps = next?.id === id + 1 && !startsBullet(text, next.text);
  const match = pattern.exec(wraps ? text + " " + next.text : text);
  if (!match || match.index >= text.length) return;
  const ids = match.index + match[0].length > text.length ? [id, id + 1] : [id];
  return { match, ids };
}

const degree =
  /\b(?:bachelor|master|doctor|b\.?\s?(?:sc|a|s|cs|math|as[c]|eng|tech)|m\.?\s?(?:sc|s|eng|a|ba)|ph\.?d|diploma)\b/i;
const school = /\b(?:university|college|institute|polytechnic|school|université)\b/i;
const split = (s: string) =>
  s
    .split(/\s*(?:[|•·・]|\s+at\s+|\s+@\s+|\s+[-–—]\s+)\s*/i)
    .map((x) => x.trim())
    .filter(Boolean);

// MA and MS after a city are also state codes.
const hasDegree = (s: string) => degree.test(s.replace(/,\s*(?:MA|MS|BA|BS)\.?$/i, ""));

const entryYear = /\b(?:19|20)\d{2}\b/;
const degreeName = (value: string) => value.replace(/[\s,.;]+$/, "").toLowerCase();

// Removing a date leaves what joined it to the name: "Bachelor of Science," or "() Northlake University".
const dateJoint = /^(?:\(\s*\)|[\s,;])+|(?<![\s,;])[\s,;]*(?:\(\s*\)?\s*)?$/g;

function educationEntry(line: Line) {
  const parts = split(line.text.replace(span, "")).map((part) =>
    part.replace(statedYear, "").replace(graduation, "").replace(dateJoint, ""),
  );
  return {
    ...line,
    institution: parts.find((part) => school.test(part)),
    credential: parts.find((part) => !school.test(part) && hasDegree(part)),
  };
}

const place = /^[\p{L} .’'-]{2,36},\s*[\p{L} .’'-]{2,25}$/u;
const site = /(?:^|\s)(https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(\/\S*)?(?=$|\s)/gi;

function jobParts(line: Line) {
  if (
    /^[-•*]|^(?:(?:professional|work|relevant) )?(?:experience|history|employment)$/i.test(line.text) ||
    line.text.length > 150
  )
    return [];
  const parts = split(line.text.replace(span, "").trim()).filter(
    (s) => !/^(?:remote|hybrid|on-?site)$/i.test(s) && !/,\s*[A-Z]{2}$/.test(s),
  );
  if (parts.length === 1 && role.test(parts[0]) && /, /.test(parts[0])) {
    const pair = parts[0].split(/, +/);
    if (pair.length === 2 && role.test(pair[0]) !== role.test(pair[1])) return pair;
  }
  return parts;
}

// Where a job's title and employer sit, in lines from its date, best guess first. Only `around` looks both ways:
// the others would take a neighbour's title when a job's own is not one we know.
const around = [0, -1, 1, -2];
const above = [0, -1, -2];
const below = [0, 1, 2];

// A marked sentence that runs on through its dates in small letters, "• Ran the 2019 – 2020 migration". A job's own date
// line can read the same, "• Full-time 2019 – 2020 on site", so this casts doubt on a date and settles nothing.
function runsOn({ text }: Line) {
  return /^[-•*].*\p{L}[\s(,]*\n[\s),]*\p{Ll}/u.test(text.replace(span, "\n"));
}

type Candidate = { id: number; parts: string[] };
const candidatesOf = (lines: Line[]) => lines.map((l) => ({ id: l.id, parts: jobParts(l) })).filter((c) => c.parts.length);

function titleAndEmployer(candidates: Candidate[]) {
  const together = candidates.find((c) => c.parts.length >= 2 && c.parts.some((part) => role.test(part)));
  const title = together ?? candidates.find((c) => c.parts.length === 1 && role.test(c.parts[0]));
  const employer =
    together ?? candidates.find((c) => c.parts.length === 1 && !role.test(c.parts[0]) && !/[.!?]$/.test(c.parts[0]));
  return title && employer ? { title, employer } : undefined;
}

// A marked description with dates can wrap onto a line that names a title and employer, "lead designer at Bay Studio".
// Without dates of its own, that line is no job when the two meet in small letters and the job before is not written
// that way too, or when the description runs on through its dates and the two lines below name a job between them.
function wrapNamesJob(line: Line, entries: Map<number, Line>, before?: { position: string; evidence: number[] }) {
  const [rest, next, last] = [1, 2, 3].map((offset) => entries.get(line.id + offset));
  if (!rest || span.test(rest.text) || !titleAndEmployer(candidatesOf([rest]))) return false;
  const words = line.text.replace(span, "").trim();
  const smallJobs = before?.evidence.length === 2 && /^\p{Ll}/u.test(before.position);
  if (!smallJobs && /^[-•*]\s*\p{Lu}.*\s\p{Ll}+\n\p{Ll}/u.test(words + "\n" + rest.text)) return true;
  // Two names on the last line are the next job's, and a mark on the first starts another description.
  if (!runsOn(line) || !next || !last || /^[▪●]/.test(next.text) || jobParts(last).length > 1) return false;
  return !!titleAndEmployer(candidatesOf([next, last]));
}

function jobsAt(offsets: number[], entries: Map<number, Line>, first: Line, doubtful: boolean, apart: boolean) {
  const jobs: {
    company: string;
    position: string;
    startDate: string;
    endDate: string;
    evidence: number[];
  }[] = [];
  let last = -1;
  let layout = "";
  for (const line of entries.values()) {
    const date = span.exec(line.text);
    if (!date) continue;
    const wraps = line !== first && wrapNamesJob(line, entries, jobs.at(-1));
    if (wraps) last = line.id + 1;
    if (wraps || (!doubtful && runsOn(line))) continue;
    // `above` and `below` place a date on a line of its own, marked or not. Beside other words it can belong to a
    // description without a mark, which must not take a job from the lines around it.
    const reach = offsets === around || !jobParts(line).length ? offsets : [0];
    // By place in the file, so a labelled line between two jobs keeps the next title out of this one. What lies
    // past another date belongs to that date, and what lies below a marked line to that line.
    const nearby = reach
      .filter((offset) => {
        const between = Math.abs(offset) < 2 ? "" : (entries.get(line.id + offset / 2)?.text ?? "");
        return !span.test(between) && !(offset > 0 && /^[-•*▪●]/.test(between));
      })
      .map((offset) => entries.get(line.id + offset))
      .filter((l) => l !== undefined)
      .filter((l) => l.id > last && (l === line || !span.test(l.text)));
    const candidates = candidatesOf(nearby);
    // A line two away can end another job's description, so it counts only when the lines beside the date fall short.
    const found = titleAndEmployer(candidates.filter((c) => Math.abs(c.id - line.id) < 2)) ?? titleAndEmployer(candidates);
    if (!found) continue;
    const { title, employer } = found;
    const position = title.parts.find((part) => role.test(part));
    const company = employer.parts.find((part) => part !== position);
    if (!company || !position || company.length > 75 || /[@<>:/]|https?\b/i.test(company)) continue;
    // A doubtful date belongs to a job only where its title and employer sit as they did for the job before, and on
    // `apart` lines if the file's sure jobs have them so. A date behind one of these marks can be a description's, so it
    // shows no place for the next.
    const place = [title.id - line.id, employer.id - line.id].join();
    if (runsOn(line) && (layout ? place !== layout : apart && title === employer)) continue;
    if (!/^[▪●]/.test(line.text)) layout = place;
    const evidence = [...new Set([line.id, title.id, employer.id])].sort((a, b) => a - b);
    jobs.push({ company, position, startDate: date[1], endDate: date[2], evidence });
    last = Math.max(...evidence);
  }
  return jobs;
}

// With nothing between jobs, each title and employer sits beside two dates. The wrong layout then leaves the
// first or last date without a job, so the one that reads the most jobs is right. A tie goes to the layout the
// first date shows, since only the heading comes before that job.
function readJobs(lines: Line[]) {
  const entries = new Map(lines.filter((line) => !describesEntry(line)).map((line) => [line.id, line]));
  const dated = [...entries.values()].filter((line) => span.test(line.text));
  function mostJobs(doubtful: boolean, apart = false) {
    const first = dated.find((line) => doubtful || !runsOn(line));
    if (!first) return [];
    const partsAt = (offset: number) => {
      const line = entries.get(first.id + offset);
      return line ? jobParts(line).length : 0;
    };
    const wholeAbove = partsAt(-1) > 1 || (partsAt(-1) > 0 && partsAt(-2) > 0);
    const shown = wholeAbove ? above : partsAt(-1) || partsAt(0) ? around : below;
    const readings = [shown, around, above, below].map((offsets) => jobsAt(offsets, entries, dated[0], doubtful, apart));
    return readings.reduce((best, jobs) => (jobs.length > best.length ? jobs : best));
  }
  const sure = mostJobs(false);
  const all = mostJobs(true, sure.some((job) => job.evidence.length > 2));
  // Doubtful dates count only when they read more, where giving the first date a job is worth one job more.
  const worth = (jobs: typeof all) => jobs.length + Number(!!jobs[0]?.evidence.includes(dated[0].id));
  return detailsForJobs(worth(all) > worth(sure) ? all : sure, lines);
}

function startsEntry(section: string, text: string, listed = false) {
  if (section === "Experience") return span.test(text);
  if (section !== "Education") return false;
  // Before another word, these are as often skills: "MS Excel" or "College radio".
  const names = listed ? text.replace(/\b(?:MS|MA|BS|BA|College|School) (?!in\b|of\b)/gi, "") : text;
  return school.test(names) || hasDegree(names);
}

export function parse(pages: string[], links: DocumentLink[] = [], marks: Mark[][] = []) {
  const lines = linesOf(pages, startsEntry, marks);
  const group = (section: string) => lines.filter((l) => l.section === section).map(sectionContent);
  const contact = group("Contact").slice(0, 8);
  const fields: Record<string, string | number | string[]> = {};
  const evidence: Record<string, number[]> = {};
  function add(key: string, value: string | number | undefined, ...ids: number[]) {
    if (value && !(key in fields)) {
      fields[key] = value;
      evidence[key] = ids;
    }
  }
  const name = contact[0] && {
    ...contact[0],
    text: split(contact[0].text)[0]?.replace(/\s+(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}\S*$/i, "") ?? "",
  };
  if (
    name &&
    /^[\p{L}][\p{L}.'’ -]{1,65}$/u.test(name.text) &&
    name.text.includes(" ") &&
    !role.test(name.text) &&
    !/resume|curriculum vitae/i.test(name.text)
  )
    add("fullName", name.text, name.id);
  let bareSite: { url: string; id: number } | undefined;
  for (const { text, id } of contact) {
    add("email", text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0], id);
    add("phone", text.match(/\+?\d?[ (.-]*\d{3}[ ).-]*\d{3}[ .-]*\d{4}\b/)?.[0]?.trim(), id);
    // Unlike job headers, role and employer belong in the same contact column.
    for (const part of text.split(/\s*(?:[|•·・]|\s+[-–—]\s+)\s*/)) {
      if (role.test(part) && /\s(?:at|@)\s/i.test(part)) continue;
      const description = school.test(part) || hasDegree(part) || role.test(part);
      if (!description && place.test(part) && !/\.\p{L}{2,}/u.test(part)) add("location", part, id);
      for (const [, protocol, host, path] of part.matchAll(site)) {
        if (/(?:^|\.)(?:github|linkedin|x|twitter)\.com$/i.test(host)) continue;
        const explicit = protocol || /^www\./i.test(host);
        if (!explicit && (description || /\.(?:js|ts|jsx|tsx|py)$|^asp\.net$/i.test(host))) continue;
        const url = (protocol || "https://") + host + (path || "");
        if (url.length > 2048) continue;
        if (explicit || path) add("personalWebsite", url, id);
        else bareSite ??= { url, id };
      }
    }
    for (const [key, re] of [
      ["xUrl", /\b(?:x|twitter)\.com\/[\w-]+/i],
      ["githubUrl", /\bgithub\.com\/[\w-]+/i],
      ["linkedinUrl", /\blinkedin\.com\/in\/[\w%-]+/i],
    ] as const) {
      const url = text.match(re)?.[0];
      if (url) add(key, "https://" + url, id);
    }
  }
  if (bareSite) add("personalWebsite", bareSite.url, bareSite.id);
  const workHistory = readJobs(group("Experience"));
  const current = workHistory.find((job) => /present|current|now/i.test(job.endDate));
  if (current) {
    fields.currentRole = current.position;
    evidence.currentRole = current.evidence;
  }
  const { skills, ids } = listedSkills(group("Skills"));
  const mentions = skillMentions(lines);
  const suggestions = !skills.length && mentions.length > 0;
  if (suggestions) {
    for (const m of mentions) {
      skills.push(m.name);
      for (const id of m.evidence) ids.add(id);
    }
  }
  if (skills.length) {
    fields.skills = skills;
    evidence.skills = [...ids].sort((a, b) => a - b);
  }
  const entriesOf = (section: string) => group(section).filter((line) => !describesEntry(line));
  const projects = readProjects(entriesOf("Projects"), links);
  const education: { startDate?: string; endDate?: string; courses?: string[]; evidence: number[] } = {
    evidence: [],
  };
  let inferredYear: { year: number; ids: number[] } | undefined;
  const entries = entriesOf("Education").map(educationEntry);
  for (const [i, line] of entries.entries()) {
    const { text, id, institution, credential } = line;
    const next = entries[i + 1];
    const courses = text.match(/^(?:(?:relevant|selected) )?(?:coursework|courses)\s*:\s*(.+)$/i);
    if (courses) {
      education.courses = courses[1]
        .split(/[|,;・·•]/)
        .map((s) => s.trim())
        .filter(Boolean);
      education.evidence.push(id);
      continue;
    }
    // Two credentials can share a school. A later date can refine only the selected degree.
    if (credential && typeof fields.degree === "string" && degreeName(credential) !== degreeName(fields.degree)) {
      if (entryYear.test(text) || (next && entryYear.test(next.text))) break;
    }
    if (fields.school) {
      const faculty =
        id === evidence.school[0] + 1 &&
        /^(?:school|college|institute) of\b/i.test(text) &&
        !entryYear.test(text);
      if (institution && institution !== fields.school && !faculty) break;
      if (credential && fields.degree && !institution && next?.institution && next.institution !== fields.school)
        break;
    }
    if (institution) add("school", institution, id);
    if (credential) add("degree", credential, id);

    const dates = educationDate(span, line, next);
    if (dates && !education.startDate) {
      education.startDate = dates.match[1];
      education.endDate = dates.match[2];
      education.evidence.push(...dates.ids);
    }
    const stated = educationDate(statedYear, line, next);
    const trailing = text.match(/\b(20\d{2})\s*\(?expected\b/i);
    if (stated) add("graduationYear", Number(stated.match[1].slice(-4)), ...stated.ids);
    else if (trailing) add("graduationYear", Number(trailing[1]), id);
    if (!dates && openStart.test(text)) continue;
    const year = (dates?.match[2] ?? text).match(/\b20\d{2}\b/g)?.at(-1);
    if (year && (dates || credential || institution))
      inferredYear ??= { year: Number(year), ids: dates?.ids ?? [id] };
  }
  if (inferredYear) add("graduationYear", inferredYear.year, ...inferredYear.ids);
  return {
    fields,
    evidence,
    workHistory,
    education,
    projects,
    skillSource: suggestions ? "mentions" : skills.length ? "listed" : "none",
    skillEvidence: mentions,
    lines,
    index: buildIndex(lines),
  };
}
