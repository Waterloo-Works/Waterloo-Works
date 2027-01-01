import {
  dateToken, educationDate, jobNames, jobRows, lastDate, openStart, rangeEnd, span, unfinishedDate, workMode,
  wrappedJobDate, yearBullet,
} from "./dates.ts";
import { linesOf, sectionContent, describesEntry } from "./headings.ts";
import { buildIndex, type Line } from "./index.ts";
import { listedSkills } from "./skills.ts";
import { detailsForJobs, readProjects, skillMentions } from "./sections.ts";
import type { DocumentLink, Mark } from "./extract.ts";

const role =
  /\b(?:engineer|analyst|developer|manager|intern|scientist|designer|consultant|researcher|assistant|specialist|director|lead|founder|associate|architect|coordinator|co-op|technician|writer|officer|president|tutor|representative|administrator)\b/i;
const graduation = new RegExp("\\s*(?:expected|graduating|class of)?\\s*" + dateToken + "$", "i");
const statedYear = new RegExp(
  "\\b(?:expected(?: graduation| to graduate)?|graduating|graduation|graduated|class of)" +
    "(?: date)?\\s*[:–—-]?\\s*(?:(?:in|by) )?(?:(?:spring|summer|fall|winter) )?(" + dateToken + ")\\b",
  "i",
);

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
const trailingYear = /\b(20\d{2})\s*\(?expected\b/i;
const degreeName = (value: string) => value.replace(/[\s,.;]+$/, "").toLowerCase();

// Removing a date leaves what joined it to the name: "Bachelor of Science," or "() Northlake University".
const dateJoint = /^(?:\(\s*\)|[\s,;])+|(?<![\s,;])[\s,;]*(?:\(\s*\)?\s*)?$/g;

function educationEntry(line: Line, wrapped: boolean, columns = split(line.text.replace(span, ""))) {
  // A later award can look like a second school and hide the real degree on this line.
  const parts = columns
    .filter((part, i) => !wrapped || i === 0 || !awardTitle.test(part.split(/\s*,/, 1)[0]))
    .map((part) => part.replace(statedYear, "").replace(graduation, "").replace(dateJoint, ""));
  return {
    ...line,
    institution: parts.find((part) => school.test(part)),
    credential: parts.find((part) => !school.test(part) && hasDegree(part)),
  };
}

const place = /^[\p{L} .’'-]{2,36},\s*[\p{L} .’'-]{2,25}$/u;
const awardTitle = /\b(?:award|medal|prize)(?:\.?$| (?:for|with|of) )/i;
const activityTitle = /\b(?:winner|finalist|tutor|host|volunteer|mentor)(?:\.?$| (?:for|with|of) )/i;

function describesActivity(description: string, sameDate: boolean) {
  const [title, detail] = description.split(/\s*,\s*/, 2);
  // A medal can name its subject after a comma. For roles that double as cities,
  // check the city and region even when a country follows them.
  if (awardTitle.test(title)) return true;
  if (detail && place.test(`${title}, ${detail}`) && !school.test(detail)) return false;
  // Dean's list can accompany a multi-year degree. Treat it as a bullet only on a repeated date.
  if (/^dean['’]s list$/i.test(title)) return sameDate;
  return activityTitle.test(title) || /^exchange (?:term|semester|year) in\b/i.test(title);
}

// Only the first description can mark a bullet. Keep distinct columns for a
// credential or graduation label, but never offer a thesis prize as a degree.
function columnsAfterActivity(text: string, schoolDate: string) {
  const date = rangeEnd.exec(text);
  if (!date) return;
  const [first, ...rest] = split(text.slice(date[0].length).replace(/^[\s,:;]+/, ""));
  const sameDate = schoolDate === date[1];
  if (first && describesActivity(first, sameDate)) return rest.filter((part) => !describesActivity(part, sameDate));
}

function educationEntries(lines: Line[]) {
  const entries = [];
  let schoolDate: string | undefined;
  for (const [i, line] of lines.entries()) {
    const columns = schoolDate && line.id === lines[i - 1].id + 1
      ? columnsAfterActivity(line.text, schoolDate)
      : undefined;
    const wrapped = !!schoolDate && educationDate(span, lines[i - 1], line)?.ids.length === 2;
    const entry = educationEntry(line, wrapped, columns);
    if (columns && !entry.credential) {
      const labelled = columns.some((text) =>
        trailingYear.test(text) || educationDate(statedYear, { ...line, text }, lines[i + 1]),
      );
      if (!labelled) continue;
    }
    schoolDate = entry.institution || entry.credential ? lastDate.exec(line.text)?.[0] : undefined;
    entries.push(entry);
  }
  return entries;
}

const site = /(?:^|\s)(https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(\/\S*)?(?=$|\s)/gi;

function jobParts(line: Line, keepQualifier = false) {
  if (
    /^[-•*]|^(?:(?:professional|work|relevant) )?(?:experience|history|employment)$/i.test(line.text) ||
    line.text.length > 150 ||
    unfinishedDate(line.text)
  )
    return [];
  const header = keepQualifier ? line.text.replace(span, "") : jobNames(line.text);
  const parts = split(header.trim()).filter((s) => !workMode.test(s) && !/,\s*[A-Z]{2}$/.test(s));
  if (parts.length === 1 && role.test(parts[0]) && /, /.test(parts[0])) {
    const pair = parts[0].split(/, +/);
    if (pair.length === 2 && role.test(pair[0]) !== role.test(pair[1])) return pair;
  }
  return parts;
}

// Where a job's title and employer sit, in lines from its date, best guess first.
// Looking in one direction keeps an unknown title from borrowing a neighbour's.
const around = [0, -1, 1, -2];
const above = [0, -1, -2];
const below = [0, 1, 2];

// A lowercase word before a range and text after it ("the 2019 – 2020 migration"), or two lowercase words
// before it ("new store, 2018 – 2019"), suggest prose. A job line like "Full time 2019 – 2020 on site" can match too.
function runsOn({ text }: Line) {
  return /(?:^|\s)\p{Ll}\S*(?:[\s(,]*\n[\s),]*\p{L}|\s\p{Ll}\S*[\s(,]*\n)/u.test(text.replace(span, "\n"));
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

// A description can wrap onto a title and employer ("lead designer at Bay Studio"). A lowercase continuation
// is less likely to be a new job unless other jobs are written that way. A line with its own dates is never a wrap.
function wrapNamesJob(line: Line, entries: Map<number, Line>, before?: { position: string; evidence: number[] }) {
  const [rest, next, last] = [1, 2, 3].map((offset) => entries.get(line.id + offset));
  if (!rest || span.test(rest.text) || !titleAndEmployer(candidatesOf([rest]))) return false;
  const words = line.text.replace(span, "").trim();
  const smallJobs = before?.evidence.length === 2 && /^\p{Ll}/u.test(before.position);
  if (!smallJobs && /^[-•*]\s*\p{Lu}.*\s\p{Ll}+\n\p{Ll}.*\p{Lu}/u.test(words + "\n" + rest.text)) return true;
  // Two names on the last line are the next job's, and a mark on the first starts another description.
  if (!runsOn(line) || !next || !last || /^[▪●]/.test(next.text) || jobParts(last).length > 1) return false;
  return !!titleAndEmployer(candidatesOf([next, last]));
}

const titleInQualifier = ({ text }: Line) => role.test(text) && !role.test(jobNames(text));

function jobsAt(
  offsets: number[],
  entries: Map<number, Line>,
  asFirst: Set<Line>,
  skipped: Set<Line>,
  apart: boolean,
  reserveNextTitle = false,
) {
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
    const wraps = !asFirst.has(line) && wrapNamesJob(line, entries, jobs.at(-1));
    if (wraps) last = line.id + 1;
    if (wraps || skipped.has(line)) continue;
    // Beside other words a date might be prose. For a qualifier that could be a title,
    // check both lines of a stacked header before using the qualifier itself.
    const qualified = titleInQualifier(line);
    const names = jobParts(line);
    let reach = offsets === around || !names.length ? offsets : [0];
    if (qualified) reach = offsets === above ? above : [...around, 2];
    // Keep gaps left by labels. Don't reach across another date, past a bullet into its continuation,
    // or back to the line just below a date we set aside.
    const nearby = reach
      .filter((offset) => {
        if (Math.abs(offset) < 2) return true;
        const between = entries.get(line.id + offset / 2)?.text ?? "";
        const previous = offset === -2 && entries.get(line.id - 3);
        if (previous && skipped.has(previous)) return false;
        return !span.test(between) && !unfinishedDate(between) && !(offset > 0 && /^[-•*▪●]/.test(between));
      })
      .map((offset) => entries.get(line.id + offset))
      .filter((l) => l !== undefined)
      .filter((l) => l.id > last && (l === line || !span.test(l.text)))
      .filter((l) => !reserveNextTitle || !qualified || l.id <= line.id || !role.test(l.text));
    const candidates = candidatesOf(nearby).filter(({ id, parts }) => {
      if (!qualified || id === line.id) return true;
      // A separate title can complete a named employer, but another title and employer cannot replace it.
      if (names.length && parts.length > 1 && !parts.includes(names[0])) return false;
      if (/^[▪●]/.test(parts[0])) return false;
      const prior = id > last + 1 ? entries.get(id - 1)?.text : undefined;
      if (!prior || !/^[-•*▪●]/.test(prior)) return true;
      // A bullet mentioning a role can wrap on either side of the article in “a lead designer”.
      return !/\b(?:an?|the)$/i.test(prior) && !(/^(?:an?|the)\s/.test(parts[0]) && role.test(parts[0]));
    });
    if (qualified && !candidates.some((c) => c.parts.some((part) => role.test(part)))) {
      candidates.unshift({ id: line.id, parts: jobParts(line, true) });
    }
    // A line two away can end another job's description, so it counts only when the lines beside the date fall short.
    const found = titleAndEmployer(candidates.filter((c) => Math.abs(c.id - line.id) < 2)) ?? titleAndEmployer(candidates);
    if (!found) continue;
    const { title, employer } = found;
    const position = title.parts.find((part) => role.test(part));
    const company = employer.parts.find((part) => part !== position);
    if (!company || !position || company.length > 75 || /[@<>:/]|https?\b/i.test(company)) continue;
    // A dated bullet can look like a job. Require the same layout as the preceding header, or separate title and
    // employer lines if the unambiguous jobs use them. A round or square bullet must not set the next job's layout.
    const place = [title.id - line.id, employer.id - line.id].join();
    if (/^[-•*]/.test(line.text) && (layout ? place !== layout : apart && title === employer)) continue;
    const evidence = [...new Set([line.id, title.id, employer.id])].sort((a, b) => a - b);
    if (!evidence.some((id) => /^[▪●]/.test(entries.get(id)!.text))) layout = place;
    jobs.push({ company, position, startDate: date[1], endDate: date[2], evidence });
    last = Math.max(...evidence);
  }
  return jobs;
}

// After an unfinished header, don't let an achievement set the layout when the next title and
// employer have their own dates.
function awardBeforeJob(line: Line, i: number, rows: Line[]) {
  const date = span.exec(line.text);
  if (!date || !yearBullet(date)) return false;
  const before = rows[i - 1];
  if (before?.id !== line.id - 1 || !unfinishedDate(before.text)) return false;
  const header = rows.slice(i + 1, i + 4).filter((row, n) => row.id === line.id + n + 1 && !describesEntry(row));
  const own = header.find((row) => span.test(row.text));
  return !!own && !titleAndEmployer(candidatesOf([own])) && !!titleAndEmployer(candidatesOf(header));
}

// With nothing between jobs, each title and employer sits beside two dates. The wrong layout then leaves the
// first or last date without a job, so the one that reads the most jobs is right. A tie goes to the layout the
// first date shows, since only the heading comes before that job.
function readJobs(lines: Line[]) {
  const { rows, originalIds } = jobRows(lines);
  const headers = rows.filter((line, i) => !describesEntry(line) && !awardBeforeJob(line, i, rows));
  const entries = new Map(headers.map((line) => [line.id, line]));
  const dated = [...entries.values()].filter((line) => span.test(line.text));
  const [first] = dated;
  if (!first) return [];
  const partsAt = (offset: number) => {
    const line = entries.get(first.id + offset);
    return line ? jobParts(line).length : 0;
  };
  const wholeAbove = partsAt(-1) > 1 || (partsAt(-1) > 0 && partsAt(-2) > 0);
  const shown = wholeAbove ? above : partsAt(-1) || partsAt(0) ? around : below;
  // Repeated wording around the first date is evidence of a header, not a continuation. When the file also
  // has bare dates, require a second occurrence before trusting a line that looks like prose.
  const words = (line: Line) => line.text.replace(span, "");
  const firstWords = words(first);
  const asFirst = new Set(dated.filter((line) => words(line) === firstWords));
  const bare = dated.some((line) => !words(line).trim());
  const unsure = new Set(dated.filter((line) => runsOn(line) && !(asFirst.has(line) && (asFirst.size > 1 || !bare))));
  // A date above its job needs a line below it, so a file that ends on a date does not place every job that way.
  const fits = shown !== below || entries.has(dated.at(-1)!.id + 1);
  function mostJobs(skipped: Set<Line>, apart = false) {
    const layouts = [skipped.has(first) ? around : shown, around, above, below];
    const readings = layouts.map((offsets) => jobsAt(offsets, entries, asFirst, skipped, apart));
    // A title below Co-op may belong to the next job. Leave it there only if that recovers a job.
    if (dated.some(titleInQualifier)) readings.push(jobsAt(around, entries, asFirst, skipped, apart, true));
    const jobs = readings.reduce((best, jobs) => (jobs.length > best.length ? jobs : best));
    // An unrecognized first title still occupies its block. Otherwise a later title can borrow the current dates.
    const firstCounts = jobs.some((job) => job.evidence.includes(first.id)) || (jobs === readings[0] && !unsure.has(first));
    return { jobs, worth: jobs.length + Number(firstCounts) + Number(fits && jobs === readings[0]) / 2 };
  }
  const sure = mostJobs(unsure);
  const all = mostJobs(new Set(), sure.jobs.some((job) => job.evidence.length > 2));
  // Keep the first date's extra vote. Half a vote breaks a tie in favour of the opening layout when it fits
  // the end of the section too. If both readings still tie, don't turn likely prose into jobs.
  const jobs = detailsForJobs((all.worth > sure.worth ? all : sure).jobs, rows);
  for (const job of jobs) {
    job.evidence = originalIds(job.evidence);
    for (const point of job.highlights ?? []) point.evidence = originalIds(point.evidence);
  }
  return jobs;
}

function startsEntry(section: string, text: string, listed = false, next?: string) {
  if (section === "Experience") return span.test(text) || !!wrappedJobDate(text, next);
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
  const entries = educationEntries(entriesOf("Education"));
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
    const trailing = text.match(trailingYear);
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
