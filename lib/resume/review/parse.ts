import {
  dateToken, durationRow, educationDate, jobNames, jobRows, lastDate, openStart, rangeEnd, span, unfinishedDate,
  weeklyHours, workMode, wrappedJobDate, yearBullet,
} from "./dates.ts";
import { describesEntry, isHeading, joiner, linesOf, sectionContent } from "./headings.ts";
import { buildIndex, type Line } from "./index.ts";
import { commas, companyEnding, jobPart, locationColumn, mode } from "./places.ts";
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
    .map((x) => x.replace(/^\s*,/, "").trim())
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

const marker = /^[-•*▪●]\s*/;
const ongoing = /^(?:present|current|now)$/i;
const columnBreak = /\s*(?:[|•·・]|\s+[-–—]\s+)\s*/;
const atEmployer = /\s(?:at|@)\s/i;
const occupationEnding = /\p{L}{2}(?:er|or|ist|ista|ian|ant)$/iu;
const jobHeading = /^(?:(?:professional|work|relevant|selected) )?(?:experience|history|employment|roles|positions)$/i;
const jobType = /^(?:permanent|contract|full[ -]?time|part[ -]?time|summer term)(?:$|\s*[,|(]|\s+(?:on[ -]?site|from home|remote|while\b))/i;
// As in “Full-time (Remote)”.
const inMode = `(?:,?\\s*\\(?${mode})?`;
// These describe a job. They name it only beside an employer, as in “Contract at Kite Works”.
const jobLabel = new RegExp(`^\\(?(?:permanent|contract|temporary|seasonal|casual|(?:full|part)[ -]?time|summer term|overview|(?:(?:key|main|job) )?(?:responsibilities|duties|tasks|projects|achievements|accomplishments|highlights|description))${inMode}\\)?$`, "i");
// These can also be the title, as in “Volunteer / Food Bank”, but never the employer.
const workLabel = new RegExp(`^\\(?(?:internship|apprenticeship|co-op|volunteer)${inMode}\\)?$`, "i");
const hours = /^\d+\s*(?:hours?|hrs?)\b/i;
const hoursName = /^\d+\s*(?:hours?|hrs?)\s+(?!(?:per|an?|each|every|weekly)\b)(\p{L})/iu;
const action = /^(?:worked|led|built|ran|managed|moved|coordinated|helped|assisted|developed|supported|improved|wrote|won|trained|mentored|coached|supervised|hired|served)\s/i;
const compoundTitle = /^(?:assisted living|built environment|led lighting|managed (?:care|services)|supported (?:employment|housing|living))\s/i;
const resultVerb = /^(?:increased|raised|grew|expanded|boosted|doubled|drove|achieved|generated|exceeded|reduced|cut|lowered|decreased|shortened|saved|streamlined|launched|optimized|delivered|designed|implemented|closed)\s/i;
const continues = /\b(?:the|with|for|by|our|a|an)$/i;
// A line that ends in one of these is unfinished, but “OR” and “IN” are states. The last six open a place's name, such
// as “the United / States”.
const joins = /(?:,|\b(?:and|or|in|at|of|to|from|near|across|[Uu]nited|[Nn]ew|San|Los|Las|Hong))$/;
// A bare number needs a preceding action or object. A range like “1 to 1” can be part of either name.
const measuredResult = /\p{L}{2}\s+(?:by|from|to)\s+[+-]?\d|\s[+-]?(?:\p{Sc}\d|\d+(?:[.,]\d+)?\s*(?:%|percent\b|x\b))/iu;

// A listed line may be the employer itself: “Contract, Inc.” or “24 Hour Fitness”. Beside a date, a lowercase word after
// the hours still describes the schedule.
function workDetail(text: string, dated: boolean, listed: boolean) {
  if (!listed) return dated && (jobType.test(text) || hours.test(text));
  if (jobType.test(text)) return !/,\s*(?:inc|ltd|llc|corp)\b/i.test(text);
  const initial = hoursName.exec(text)?.[1];
  if (initial) return dated && initial === initial.toLowerCase();
  return hours.test(text) || weeklyHours.test(text);
}

function jobParts(text: string, dated: boolean, listed: boolean, followsTitle = false) {
  const directed = atEmployer.test(text);
  const columns = split(text).filter((part) => !workDetail(part, dated, listed));
  const describes = (part: string) => workMode.test(part) || durationRow.test(part);
  const qualifies = (name: string) => describes(name) || jobLabel.test(name) || workLabel.test(name);
  const found = columns.map((part) => {
    const names = describes(part) ? { name: "" } : jobPart(part, role, school, directed);
    // “Hybrid, Toronto, ON” and “Co-op, Waterloo, ON” are a place with its kind of work, and name nothing.
    const kind = names.name === part ? "" : names.name || names.possible || "";
    return qualifies(kind) ? { name: "" } : names;
  });
  // “Contract | Kite Works” needs its work type as the title. Beside two names, or none, it is not one.
  const others = found.filter(({ name }) => name && !jobLabel.test(name));
  const needed = dated || (others.length === 1 && !found.some((part) => part.possible));
  // “Developer | Shopify, Ottawa, Canada | Internship” has both of its names without the work type, but “Volunteer |
  // Uber | Toronto” needs it as the title. There only a first column tells “Cashier” from a name such as “Uber”.
  const both = found.filter(({ name, possible }) => possible || (name && !qualifies(name))).length > 1;
  const titled = found.some(({ name }, i) => !qualifies(name) && (i ? role.test(name) : isOccupation(name)));
  const names = found.map((part, i) => {
    const label = both && (titled || i === found.length - 1) ? qualifies(part.name) : !needed && jobLabel.test(part.name);
    return label ? { ...part, name: "" } : part;
  });
  const parts = names.map(({ name }) => name).filter(Boolean);
  // “Quill, Canada | Remote” can open with an employer, but “Remote | Toronto, Canada” only adds the place.
  const possible = (parts.length ? names : names.slice(0, 1)).find((part) => part.possible)?.possible;
  const possibleFirst = names.find((part) => part.name || part.possible)?.name === "";
  const detail = names.some((part, i) => part.name !== columns[i]);
  if (parts.length === 1 && !directed && /, /.test(parts[0])) {
    const pair = parts[0].split(commas);
    // “Manager, HR” is one title, but in “Barista, IBM” and “Developer, TD, Toronto, ON” the letters can name the
    // employer. Below a title, “Studio, C” can be one name.
    const together = role.test(pair[0]) ? columns.includes(parts[0]) && /^[A-Z]\.?[A-Z]\.?$/.test(pair[1])
      : followsTitle && /^(?:[A-Z]\.?){1,3}$/.test(pair[1]);
    // “Engineer, Payments | Shopify, Ottawa, Canada” has its employer, and so has “Engineer, Payments | Holt Law, P.C.”.
    // “Developer, Quill | Toronto, Canada” may not.
    const separate = !!possible && (qualifies(pair[1]) || names.some((part, i) =>
      part.possible && !locationColumn(columns[i]) && (columns[i].split(commas).length > 2 || companyEnding.test(part.possible))));
    if (pair.length === 2 && !together && !separate) {
      // A title on another line leaves “Quill, Inc., Toronto” and “Fern, Vale & Holt, Inc.” whole. “Quill, Inc.,
      // Developer” has its own.
      const company = pair.some((name) => name.includes(",")) && !pair.some(isOccupation);
      return { parts: pair, detail, whole: detail || company ? parts[0] : undefined };
    }
  }
  // A place between the employer and title must not become the title.
  if (parts.length > 2 && !directed && !role.test(parts[0]) && !role.test(parts[1])) {
    const title = parts.find((part) => role.test(part));
    if (title) return { parts: [parts[0], title], detail };
  }
  return { parts: parts.slice(0, 2), possible, possibleFirst, detail };
}

function looksLikeProse(name: string) {
  const words = name.split(" ");
  const link = /^(?:of|and|in|to|for|de|&)$/i;
  // An article can be part of a title but, unlike a linking word, can start an action's object.
  if (words.length > 1 && role.test(words[0]) && link.test(words[1])) return false;
  return words.slice(1).some((word) =>
    !/^\p{Lu}/u.test(word) && !link.test(word) && !/^the$/i.test(word) && !role.test(word) && !/^\d+$/.test(word),
  );
}

// A sentence can contain a date range, or wrap onto a line that looks exactly like a job.
// Its original lines stay available for highlights, but cannot supply a header's missing names.
function headerRow(line: Line, previous?: Line) {
  const { id, text } = line;
  if (describesEntry(line) || text.length > 150 || jobHeading.test(text) || unfinishedDate(text)) return;
  const date = span.exec(text);
  const listed = /^[▪●]/.test(text);
  const words = text.replace(marker, "");
  if (!date && previous?.id === id - 1 && (marker.test(previous.text) || action.test(previous.text))) {
    if (continues.test(previous.text.replace(span, "").trim())) return;
  }
  const column = jobNames(words);
  // “Quill, Inc. –” also leaves a dash. A school's line keeps its own, since there it can be the minus of “GPA A-”.
  const names = date ? column.text.replace(dateJoint, "").replace(/[\s,;]*[-–—]$/, "").trim() : words;
  // An explicit pair belongs together even when hours or a work type come first.
  const joined = names.split(columnBreak).find((part) => atEmployer.test(part));
  const pair = joined && jobParts(joined, false, false);
  const directed = !!pair && pair.parts.length === 2;
  const followsTitle = !date && previous?.id === id - 1 && !span.test(previous.text) && role.test(previous.text);
  const { parts, possible, possibleFirst, detail, whole } = directed ? pair : jobParts(names, !!date, listed, followsTitle);
  const location = !!possible && locationColumn(names);
  // “Kite Works, Toronto, ON” can be the employer, or a team beside it. “Kite Works | Toronto, ON” is only read as the
  // employer, since “Jane Doe, Manager” under the job would otherwise take its place beside an unfamiliar title.
  const office = !possible && parts.length === 1 && !isTitle(parts[0]) &&
    /,[^,|•·・–—]+,\s*[A-Z]{2}[\s|•·・]*$/.test(names);
  if (date && parts.length < 2 && yearBullet(date) && previous?.id === id - 1 && unfinishedDate(previous.text)) return;
  const first = parts[0] ?? "";
  // A dated accolade beside a role bullet is not a second employer.
  if (listed && date && parts.length === 1 && /\bof the (?:week|month|quarter|year)$/i.test(first)) return;
  // A result can put its amount on either side of the employer join. A level number alone is not a result.
  if (parts.some((part) => measuredResult.test(part))) return;
  // Look past the list number or date separator for every sentence check, but leave names and highlights intact.
  const clean = (value: string) => (listed ? value.replace(/^[\s|•·・–—(-]*(?:\d+[.)]\s+)?/, "") : value);
  const opener = clean(first);
  // “Turnover” ends like “grower”, so a suffix alone cannot turn a result into a title.
  // Ignore the level only when identifying the occupation, not in the suggested name.
  if (directed && resultVerb.test(opener)) {
    const title = opener.replace(/ \(?(?:(?:level|tier) )?(?:[ivx]+|L?\d+)\)?$/i, "");
    const noun = title.slice(title.lastIndexOf(" ") + 1);
    const trade = /^(?:cut (?:flowers?|(?:and|&) \p{L}+)|raised floor|closed caption(?:ing)?) /iu.test(title);
    const occupation = role.test(noun) || (trade && occupationEnding.test(noun));
    if (!occupation || /\b(?:as|by|for|per|with)\b/i.test(title)) return;
  }
  const occupation = listed && !directed && parts.length === 2 && role.test(opener.split(" ").at(-1)!) &&
    !/\b(?:as|by|for|with|to|the|every|our|a|an)\b/i.test(opener);
  const compound = listed && compoundTitle.test(opener);
  const lowercase = /\s\p{Ll}/u.test(opener);
  // “Managed services engineer” in its own column is a title, but “Managed senior engineer” is not.
  const startsAction = action.test(words) || (joined && action.test(joined));
  if (startsAction && (!opener.includes(" ") || lowercase) && !(compound && occupation)) return;
  // A number, a date or a less common verb can hide a listed sentence from that check. A column after a date can still
  // hold a title, and a lone “Spoke” can be an employer.
  if (listed && !compound && (lowercase || (directed && !opener.includes(" ")))) {
    const sentence = (value: string) => action.test(clean(value)) || /^(?:spoke|taught|interviewed)\s+\p{L}/iu.test(clean(value));
    if (sentence(words) || (!occupation && sentence(names)) || (joined && sentence(joined))) return;
  }
  if (/^\p{L}+ed (?:\d|(?:as|with|for|the|a|an|to|on|in)\b)/iu.test(opener)) return;
  // Staff ends the object in "Trained new staff" but modifies a title in "Embedded Staff Engineer".
  if (/^\p{L}+ed (?:[\p{L}-]+ )*(?:staff|team)$/iu.test(opener)) return;
  if (/^\p{L}+ed \p{Ll}+s$/u.test(opener)) return;
  if (date && !directed && (parts.length || possible)) {
    const aroundDate = words.replace(span, "\n");
    if (/(?:^|\s)\p{Ll}\S*[\s(,]*\n[\s),]*\p{L}/u.test(aroundDate)) return;
    if ((parts.length === 1 || possible) && /,\s*\n/.test(aroundDate) && (marker.test(text) || (!office && /\s\p{Ll}/u.test(first)))) return;
  }
  if (parts.some((part) => !/\p{L}/u.test(part) || /[<>:!?]|https?\b/i.test(part))) return;
  const single = !date && parts.length === 1;
  const bullet = single && marker.test(text);
  // A wrapped description can end in “shift” or “Berlin, Germany”. Only weaken that line, since the next job can start
  // there with “lululemon”. A line under 25 characters, such as “Toronto, Ontario, Canada”, rarely wraps.
  const endsText = !marker.test(text) && previous?.id === id - 1 && previous.text.length >= 25 && (/^\p{Ll}/u.test(text) ||
    (text.endsWith(".") && !companyEnding.test(text)) || continues.test(previous.text) || joins.test(previous.text));
  // The comma in “Manager, HR” is part of the title, but two commas make a list. Beside “Holt Law, P.C.” one comma still
  // counts, since otherwise a city under them would become the employer.
  const wholeTitle = !possible && role.test(first) && first.split(commas).length < 3;
  const prose = !date && (bullet || !companyEnding.test(first)) &&
    (endsText || (parts.length < 2 && (looksLikeProse(first || possible || "") || (commas.test(first) && !wholeTitle))));
  return { id, date, parts, whole, directed, listed, bullet, prose, possible, possibleFirst, location, office,
    detail: detail || column.qualified, heading: !date && isHeading(text) && !joinsTitle(text) };
}

type Row = NonNullable<ReturnType<typeof headerRow>>;

const isTitle = (name: string) => role.test(name) || workLabel.test(name);
// “Cashier, Deli” is as clear a title as “Cashier”.
function isOccupation(name: string) {
  const [first] = name.split(commas);
  return role.test(name) || (!first.includes(" ") && occupationEnding.test(first));
}
// “Education and Outreach Coordinator” is a title, but “Experience and Volunteer” is a heading.
function joinsTitle(text: string) {
  const words = text.split(joiner).at(-1)!.split(" ");
  const last = words.at(-1)!;
  return words.length > 1 && (role.test(last) || occupationEnding.test(last));
}
const validEmployer = (name: string) => name.length <= 75 && !/[@/]/.test(name) && !workLabel.test(name);

function header(rows: Row[]) {
  const dates = rows.flatMap((row) => (row.date ? [row.date] : []));
  if (dates.length !== 1) return;
  const [date] = dates;
  // “Developer at Maple Labs, UK” already supplies both names. An office beside the
  // dates qualifies that location, not a third name.
  const pair = rows.find((row) => row.directed && row.detail);
  if (pair && rows[0] === pair && rows.at(-1)?.date && rows.length > 1 &&
      rows.slice(1).every((row) => row.parts.length <= 1 && !role.test(row.parts[0] ?? ""))) {
    rows = [pair, { ...rows.at(-1)!, parts: [] }];
  }
  const countNames = () => rows.reduce((n, row) => n + row.parts.length, 0);
  // “Barista, Quill, Toronto, ON” has both names, but “Shopify, Bengaluru, Karnataka, India” is one when another line
  // has the title. Reading two names there is a little weaker, so that the other line is found. Without a known title, a
  // Co-op after the dates is the title too, and a line that is only a place then hides no employer.
  const coOp = /[|•·・(,]\s*co-op\)?$/i.test(date.input);
  const untitled = coOp && !rows.some((row) => row.parts.some(isOccupation));
  if (countNames() + Number(untitled) > 2) rows = rows.map((row) => (row.whole ? { ...row, parts: [row.whole] } : row));
  // “Developer, Quill” has both names, so “Kite Works, Toronto, ON” beside it only adds the team or office.
  if (countNames() > 2) rows = rows.map((row) => (row.office ? { ...row, parts: [] } : row));
  const divided = rows.some((row) => row.whole && row.parts.length === 2);
  const count = countNames();
  const extra = count < 2 && rows.find((row) => row.possible && !(untitled && row.location));
  const names = rows.flatMap((row) =>
    row !== extra ? row.parts : row.possibleFirst ? [row.possible!, ...row.parts] : [...row.parts, row.possible!]);
  // A final Co-op qualifier can supply a missing title, but yields to a separate name.
  const fallback = coOp && names.length === 1 && !role.test(names[0]);
  if (fallback) names.push("Co-op");
  if (names.length !== 2) return;
  const [first, second] = names;
  const directed = rows.some((row) => row.directed);
  let reversed: boolean | undefined;
  if (directed) reversed = false;
  // In “Kite Harbour, Canada | Tester” only the first name could be a place, so the other is the title.
  else if (extra && extra.parts.length) reversed = extra.possibleFirst;
  else if (isTitle(first) !== isTitle(second)) reversed = isTitle(second);
  else if (companyEnding.test(first) !== companyEnding.test(second)) reversed = companyEnding.test(first);
  // When the order depends on other headers, either name could still become the employer.
  if (reversed !== true && !validEmployer(second)) return;
  if (reversed !== false && !validEmployer(first)) return;
  const evidence = rows.filter((row) => row.date || row.parts.length || row === extra).map((row) => row.id);
  if (evidence[0] !== rows[0].id || evidence.at(-1) !== rows.at(-1)!.id) return;
  const stacked = rows.some((row) => row.parts.length === 1);
  // The same employer can support both readings. Prefer two intact names over a
  // lone bullet, but keep a recognizable marked title ahead of a trailing note.
  const intact = rows.every((row) => !row.bullet && !row.prose);
  // Two listed roles can be the last highlight and the next title. Prefer a title beside an employer.
  // A final Co-op proves nothing here, since it also ends employer names.
  const twoRoles = stacked && reversed === undefined && rows.every((row) => row.listed) && names.every((name) => {
    const words = name.split(" ");
    const last = words.at(-1)!;
    return (role.test(last) && !/^co-op$/i.test(last)) || (role.test(words[0]) && /^(?:to|of|for)$/i.test(words[1]));
  });
  const fragment = twoRoles || rows.some((row) => row.prose && (row.bullet || commas.test(row.parts[0])));
  const title = reversed ? second : first;
  const known = directed || isOccupation(title);
  // A Co-op qualifier outranks an unsupported bullet but yields even to a lowercase separate name.
  const unsupported = coOp && (fallback || !known) && rows.some((row) => row.bullet);
  // A city can sit between two titles on a promotion. That pair is weaker than a named employer.
  const twoTitles = role.test(first) && role.test(second) && rows.some((row) => row.detail && !row.parts.length);
  const possible = extra ? extra.possible : undefined;
  // “Berlin, Germany” could hide an employer, but never a title.
  if (reversed !== undefined && title === possible) return;
  // Under 1, so a known title beside “Quill, India” still outranks a skills line such as “Python, SQL”.
  const penalty = possible ? (companyEnding.test(possible) ? 0.5 : 0.9) : Number(twoTitles);
  // An employer-first stack can be in either order until the other jobs are read.
  const secondTitle = reversed === undefined && isOccupation(second);
  const markedTitle = !known && !fragment && rows.some((row) => row.bullet && row.parts[0] === title) && title;
  // “Hackathon Winner | 2018 – 2019” is not an employer. “Best Booth | 2018 – 2019” is not one either, but it
  // reads just like “Best Buy | 2018 – 2019”, which is.
  const dated = ongoing.test(date[2]) ? undefined : rows.find((row) => row.listed && row.date && row.parts.length === 1);
  const name = dated && !role.test(dated.parts[0]) ? dated.parts[0] : "";
  const award = / (?:winner|finalist)$/i.test(name) || awardTitle.test(name);
  const awardLike = !award && /^(?:best|top|outstanding) /i.test(name);
  // A heading can look like an employer, as in “Juno Awards”, so it is only the last choice for a name. A list such
  // as “Python, SQL” is weaker still.
  const strength = rows.some((row) => row.heading) ? -1.2 : fragment || unsupported ? -1 : fallback ? -0.5 - penalty :
    Number(intact) + Number(known || secondTitle) - penalty - (divided ? 0.1 : 0);
  return {
    first, second, directed, reversed, stacked, date, evidence, strength, markedTitle, award, awardLike, possible,
    location: !!extra && extra.location, fallback: fallback || !!extra || divided, guess: intact && !known,
    passesPlace: !!extra && rows.some((row) => row !== extra && row.possible),
  };
}

type Header = NonNullable<ReturnType<typeof header>>;
type Reading = { count: number; confidence: number; placed: number; job?: Header; previous?: Reading };

// “Oak & Ash, Texas, United States” above each title looks like the place below each job.
// It is a place when the last one in the run has no dates within two lines under it.
function placeBelow(rows: (Row | undefined)[], i: number) {
  while (rows[i]?.location) {
    const dated = rows.slice(i + 1, i + 3).findIndex((row) => row?.date);
    if (dated < 0) return true;
    i += dated + 2;
  }
  return false;
}

// best[i] covers the first i lines. A header can span three rows plus a place or length. Compare
// skipping the last line with adding that header to the best reading before it. This lets the
// layout change between jobs without sharing names or dates. Prefer clearer pairs on a tie.
function readJobs(original: Line[]) {
  const { rows: lines, originalIds } = jobRows(original);
  const rows = lines.map((line, i) => headerRow(line, lines[i - 1]));
  // Candidates sharing one date row share its match object, even when another job has the same dates.
  const markedTitles = new Map<RegExpExecArray, string>();
  // Lines of a job that is whole without its neighbors. Past the first line, a mark can only be on a lone date. A marked
  // first line is the only one kept, since the lines after it can also start the next job, even below a lone date:
  // “Line cook / ● 2024 – Present / Tim Hortons / Sales Associate / ● Best Buy | 2021 – 2023”.
  const whole = new Set(rows.flatMap((_, i) => [2, 3, 4].flatMap((size) => {
    const block = rows.slice(i, i + size).filter((row) => row) as Row[];
    const job = block.length === size && block[size - 1].id - block[0].id === size - 1 && header(block);
    if (!job || job.awardLike || block.slice(1).some((row) => row.listed && row.parts.length)) return [];
    return block[0].listed ? [block[0]] : block;
  })));
  const best: Reading[] = [{ count: 0, confidence: 0, placed: 0 }];
  const last = rows.at(-1);
  // With the employer before the title, a name below it that could be a place cannot supply
  // another employer for a promotion, even if the promotion has dates of its own.
  const [first, second] = rows.flatMap((row) =>
    row?.heading ? [] : row?.possible ? [...row.parts, row.possible] : row?.parts ?? []);
  // “Bell canada” scores as the end of a sentence, so it would lose to the place below its job. There a title like
  // “Cashier” counts too. After any other name that would drop a later job whose title comes first.
  const startsWithEmployer = !!second && !isOccupation(first) &&
    (role.test(second) || (isOccupation(second) && !!rows.find((row) => row && !row.heading)?.prose));
  for (const [i, row] of rows.entries()) {
    let reading = best[i];
    const block: Row[] = [];
    let dateOnly: Row | undefined;
    for (let j = i; row && j >= 0 && j >= i - 3; j--) {
      const part = rows[j];
      if (row.id - lines[j].id !== i - j) break;
      if (!part) break;
      // A one-word city bullet could also be a title. Skip it only between a complete pair and its date.
      if (j === i - 1 && !part.date && (!part.parts.length || /^[-•*▪●]\s*\p{Lu}\p{L}+$/u.test(lines[j].text))) {
        const other = rows[j - 1];
        const [range, pair] = row.date ? [row, other] : [other, row];
        if (range?.date && pair && !pair.date) {
          if (!range.parts.length && pair.parts.length === 2) continue;
          if (part.listed && !part.parts.length && range.parts.length === 1) {
            if (pair.parts.length === 1) continue;
            // A location after a date cannot replace either name across a marked work type, in either order.
            const { input, index } = range.date;
            if (pair.directed && !input.slice(0, index).replace(marker, "") && /^\s*[|•·・]/.test(input.slice(index + range.date[0].length))) {
              dateOnly = range;
              continue;
            }
          }
        }
      }
      if (!part.date && !part.parts.length && !part.detail) break;
      block.unshift(part);
      if (block.length > 3 && !block.some((item) => !item.date && !item.parts.length)) break;
      const job = header(dateOnly ? block.map((r) => r === dateOnly ? { ...r, parts: [] } : r) : block);
      if (!job) continue;
      // “Quill, Canada” could be a place there, but not “Holt Law, P.C.”.
      if (job.possible && startsWithEmployer && !companyEnding.test(job.possible) &&
        (job.first !== job.possible || (job.location && placeBelow(rows, i + 1)))) continue;
      const previous = best[j];
      if (job.markedTitle) markedTitles.set(job.date, job.markedTitle);
      // An award adds no job. A name like one adds a job that loses a tie to any other, or nothing when it takes a line
      // from a whole job. With titles first, neither does “Berlin, Germany / Cashier” nor, right under a known title,
      // “Cedar / 2022 – 2023 / Berlin, Germany”.
      const above = rows[j - 1];
      const unsureTitle = role.test(first) && !!job.possible && job.reversed === undefined &&
        (job.first === job.possible || (above?.parts.length === 1 && !above.heading && role.test(above.parts[0])));
      const counts = !job.award && !unsureTitle && !(job.awardLike && block.some((row) => whole.has(row)));
      const count = previous.count + Number(counts);
      // Headings come before their dates, or after them in a file that opens with dates. Two names on a line on the
      // other side are a list such as “Python, SQL”. Without a known title it scores below every other reading. With
      // one, it only gives way near “Quill, India”, where an unfamiliar title beside Quill scores 0.1.
      // A stacked job reads that line as one name, so it only loses what a known title adds.
      const list = rows.find(Boolean)?.date ? block[0] : block.at(-1)!;
      const isList = !list.date && list.parts.length === 2 && (job.reversed === undefined ||
        rows.slice(Math.max(0, j - 2), i + 3).some((item) => item?.possible));
      const most = job.stacked ? 1 : job.reversed === undefined ? -1.5 : 0.05;
      // Right below a job that does not start with its employer, “Toronto, Canada” above a title can be that job's place.
      // Without this it outranks “Bell canada”. Below any other line it is the next employer, as “Quill, Canada” would be.
      const lastPlace = !!job.reversed && !!block[0].possible && !!previous.job && !previous.job.reversed &&
        previous.job.evidence.at(-1) === above?.id;
      const strength = (isList ? Math.min(job.strength, most) : job.strength) - (lastPlace ? 0.2 : 0);
      const weight = !job.awardLike ? strength : counts ? strength - 4 : Math.max(0, strength);
      const confidence = previous.confidence + weight;
      // When a role has no employer, crossing the place under its dates can steal the next employer.
      const next = rows[i + 1];
      const joinedNames = block[0].parts.length && block[1]?.parts.length;
      const hasPlace = ((joinedNames || last?.date) && block.some((item) => item.detail)) ||
        (joinedNames && last?.detail && next?.detail && !next.date);
      // Of two lines that could each be a place, the first is the employer unless it can be the last job's place.
      const opensJob = job.passesPlace && (!rows[j - 1] || !!previous.job?.passesPlace);
      // A place under the dates ends that job, so names read from below it belong to the next one.
      const pastPlace = (startsWithEmployer || !!last?.date) && block.some((item) => item.detail);
      // With titles first, a second line under “Quill, India” is that job's place, not the next employer.
      const takesPlace = !startsWithEmployer && !!block[0].possible && !!above?.possible &&
        above.possible === previous.job?.possible;
      const placed = previous.placed - Number(takesPlace) +
        (row.date ? Number(opensJob || (!!hasPlace && !job.possible)) : -Number(pastPlace));
      const clearer = confidence > reading.confidence ||
        (confidence === reading.confidence && (placed > reading.placed || previous === reading));
      if (count > reading.count || (count === reading.count && clearer)) {
        reading = { count, confidence, placed, job, previous };
      }
      // The title can be above “Quill / Kite Works, Toronto, ON”.
      if (!job.fallback && !block.some((item) => item.office)) break;
    }
    best.push(reading);
  }
  const selected: Header[] = [];
  for (let end: Reading | undefined = best[rows.length]; end?.job; end = end.previous) selected.push(end.job);
  // A repeated extra line beside an otherwise complete job is a place, not a promotion's employer.
  const used = new Set(selected.flatMap((job) => job.evidence));
  const unused = new Set(rows.flatMap((row) => row?.possible && !used.has(row.id) ? [row.possible] : []));
  const headers = selected.reverse().filter((job) => !job.possible || !unused.has(job.possible));
  // Other split headers give the best clue to name order. Occupational endings alone are weak
  // evidence, so use them to reverse the title-first default only when the headers agree.
  const separate = headers.filter((job) => !job.directed);
  const known = separate.find((job) => job.evidence.length > 1 && job.reversed !== undefined);
  const employerFirst = known?.reversed ?? separate.every(({ first, second }) =>
    !occupationEnding.test(first) && occupationEnding.test(second),
  );
  const jobs = headers.map(({ first, second, reversed, date, evidence }) => {
    const [position, company] = (reversed ?? employerFirst) ? [second, first] : [first, second];
    return { position, company, startDate: date[1], endDate: date[2], evidence: originalIds(evidence) };
  });
  // A lone stack has no neighboring layout to distinguish two equally plausible names.
  const [only] = headers;
  const uncertainOrder = headers.length === 1 && only.stacked && only.reversed === undefined &&
    occupationEnding.test(only.first) === occupationEnding.test(only.second);
  const workHistory = detailsForJobs(jobs, original);
  const i = workHistory.findIndex((job) => ongoing.test(job.endDate));
  const alternative = headers[i]?.guess && markedTitles.get(headers[i].date);
  const competing = !!alternative && alternative !== workHistory[i].position;
  return { workHistory, current: workHistory[i], uncertainCurrentRole: i >= 0 && (uncertainOrder || competing) };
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
    for (const part of text.split(columnBreak)) {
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
  const { workHistory, current, uncertainCurrentRole } = readJobs(group("Experience"));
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
    uncertainCurrentRole,
    education,
    projects,
    skillSource: suggestions ? "mentions" : skills.length ? "listed" : "none",
    skillEvidence: mentions,
    lines,
    index: buildIndex(lines),
  };
}
