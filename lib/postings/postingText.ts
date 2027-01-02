import { couldHoldCredential, eligibleBefore, endsValue, looksGenerated, statesValue } from "./credentialWording.ts";

// NFKC expands ½ and flattens raised digits. Mark the number boundaries first.
export function normalizePosting(value: string) {
  return value.replace(/\p{Cf}/gu, "").replace(/[\u2010\u2011]/g, "-")
    .replace(/(\p{Nd})(?=[¼½¾⅐-⅟↉])/gu, "$1 ")
    .replace(/[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, "^$&")
    .normalize("NFKC");
}

// An at sign needs a domain, not just a word on each side, also when it is written out as (at) or [at]:
// "Software Engineer (at) Acme" is a title. Spelled-out dot parts go with the address.
const writtenAt = /[[({] ?(?:at|@) ?[\])}]/i;
const writtenDot = /[[({] ?(?:dot|\.) ?[\])}]/i;
const domain = String.raw`(?:\[[\da-f:.]+\]|[\p{L}\p{N}_-]+(?: ?\.[\p{L}\p{N}]| \. | ?${writtenDot.source}| dot ))`;
const atSign = `(?:@|${writtenAt.source})`;
// One address can repeat the sign to put off scrapers, as in "ada@@example.com" or "ada@(at)example.com".
const repeatedAt = new RegExp(`${atSign}(?: ?${atSign})+`, "gi");
// "ada@example. com" holds a stray space. In "We use @Input. Ship weekly." the sign starts a word.
const spacedDot = /([^\s<>@]@[\p{L}\p{N}-]+\.) (?=\p{Ll}{2,}(?![\p{L}\p{N}]))/gu;
const address = new RegExp(String.raw`<?[^\s<>@]{1,120} ?${atSign} ?(?=${domain})` +
  String.raw`[^\s<>@,;]+(?: ?(?:${writtenDot.source} ?|dot |\. *)[^\s<>@,;]+)*>?`, "giu");
// A spaced @ can introduce a company, including a domain like Scale.ai. "Reach jane @ Doe.ca" gives an address.
const company = new RegExp(String.raw` (?:@ (?=\p{Lu})|[[({] ?[Aa][Tt] ?[\])}] \p{Lu}[\p{L}\p{N}-]* Dot )`, "u");
const contacted = /\b(?:reach|contact|e-?mail|message|write to)(?: (?:me|us|at|to|on))*:? $/i;
const isCompany = (match: string, before: string) =>
  company.test(match) && !(/^\p{Ll}/u.test(match) && contacted.test(before.slice(-40)));
const foldedAt = (text: string) => text.replace(repeatedAt, "@").replace(spacedDot, "$1");

export function withoutAddresses(text: string) {
  text = foldedAt(text.replace(/&commat;|&#(?:0*64|x0*40);/gi, "@"));
  if (!text.includes("@") && !writtenAt.test(text)) return text;
  return text.replace(address, (match, at) => isCompany(match, text.slice(0, at)) ? match : "");
}

// Where something private starts in the first line, and how much of the second line is left after it.
export type Cut = [start: number, rest: number];
function crossing(first: string, second: string, joined: string, start: number, length: number): Cut | undefined {
  const rest = joined.length - start - length;
  if (start < first.length && rest < second.length) return [start, rest];
}

export function addressAcross(first: string, second: string) {
  const joined = foldedAt(first + " " + second);
  if (!joined.includes("@") && !writtenAt.test(joined)) return;
  for (const { 0: match, index } of joined.matchAll(address)) {
    const cut = crossing(first, second, joined, index, match.length);
    if (cut && !isCompany(match, joined.slice(0, index))) return cut;
  }
}

// An explicit label or domestic dialing prefix takes priority over a possible pay
// range. Separators must not join numbers on different lines in the posting form.
const labeled = /(?<=\b(?:call|tel|telephone|phone|mobile|fax|text)[:. ]{1,3})\d(?:[ ()-]{0,3}\d|\.\d){9,14}/;
const domestic = /0\d{4}[ .-]?\d{3}[ .-]?\d{3}/;
const date = /\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4}/;
// Short amounts need a decimal point or a four-digit upper bound could also
// protect the last group of 519 555-0106.
const amount = /(?:(?:\d{2,3} \d{3}|\d \d{3} \d{3}|\d{5,7})(?:\.\d{1,2})?|\d{1,4}\.\d{1,2})/;
const range = `${amount.source} *- *${amount.source}`;
const northAmerican = /(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})(?: *[./-] *| ?)\d{3}(?: *[./-] *| ?)\d{4}/;
const international = /\+\d(?:[ ()-]{0,3}\d|\.\d){8,14}/;
const grouped = /\d{1,4}(?:[ .-]\d{2,4}){2,5}/;
// Outside the 3-3-4 pattern, require a dialing prefix before joining across slashes.
const slashed = /(?:\+\d{1,5}(?: \(?\d{1,5}\)?)?|\(?0\d{2,4}\)?) *\/ *\d(?:[ ()./-]{0,3}\d){4,13}/;
const phones = [slashed, northAmerican, international, grouped].map(pattern => pattern.source).join("|");
const number = new RegExp(String.raw`(?<!\d)(?:${labeled.source}|${domestic.source}|(${date.source}|${range})|(${phones}))` +
  String.raw`(?: *(?:ext\.?|x) *\d+)?(?!\d)`, "gi");

export function withoutPhones(text: string, hide = (_phone: string) => "") {
  return text.replace(number, (match, kept, phone) => {
    if (kept) return match;
    if (!phone || phone.startsWith("+") || phone.replace(/\D/g, "").length >= 10) return hide(match);
    return match;
  });
}

const token = /(?:ww_submit_|sb_secret_|sk-[\w-]{15}|gh[pousr]_\w{10}|eyJ[\w-]{5,}|[a-z0-9_-]{60})[^ ,;]*/gi;
const longName = /authorization|password|passwd|pass ?phrase|bearer|passcode|client[_ -]?secret|api[_ -]?(?:key|secret|token)|(?:access|refresh|auth|session)[_ -]?token/;
// A bare "token", "secret" or "pin" also names ordinary things. Require an assignment or a code.
const suffix = String.raw`(?:s|\d+)?(?:_\w+)?\b(?:\*\*|["'])?`;
const shortNames = String.raw`token|pin|secret|(?:secret|access)[_ -]?key`;
// "The secret to great software: small teams" shares no secret.
const shortName = String.raw`(?:${shortNames})(?=${suffix} *(?:[:=]|(?:is +)?\d{4,}|(?:for|(?<!secret )to) [^.!?;]{1,120}[:=]))`;
// A name can carry a short prefix, as in DB_PASSWORD or APP_SECRET. Each word is read from a few places at most.
const label = new RegExp(String.raw`(?:\*\*|["'])?\b(?:[a-z\d]{1,20}_){0,3}?(${longName.source}|${shortName})${suffix}`, "i");
const names = new RegExp(label.source, "gi");

// The value may be on the next nonblank line, including after a longer label or an HTML line break.
export function isCredentialLabel(line: string) {
  if (!/(?:[:=]| [-–—]|\bis)(?:\*\*)?$/i.test(line)) return false;
  const found = label.exec(line);
  if (!found || /[.!?]\s/.test(line.slice(found.index))) return false;
  if (/^authorization$/i.test(found[1])) {
    const before = line.slice(0, found.index);
    if (eligibleBefore.test(before) || (before && !/^ *[:=]/.test(line.slice(found.index + found[0].length)))) return false;
  }
  return true;
}

// "API key" or "Portal password" on a line of its own names a credential without a mark for its value.
const nameOnly = new RegExp(String.raw`^(?:[\p{L}'’-]+ ){0,4}(?!authorization)(?:${longName.source}|${shortNames})s?$`, "iu");
export const namesCredential = (line: string) => nameOnly.test(line);

// Curly quotes stop at the next opener. Breaking on an ambiguous ending below bounds the scan for unclosed values.
const assignedValue = /( *[:=] *(?:\*\* *)?| +is +| +)((?:bearer|basic|token) +)?("[^"]*"|'[^']*'|“[^“”]*”|‘[^‘’]*’|[^ ,;]+)/;
const credential = new RegExp(label.source + assignedValue.source, "gi");

// A year can be part of a work term, unlike an isolated code.
const code = /\b(?!(?:19|20)\d\d\b)\d{4,}\b/;
export const isCode = (text: string) => code.test(text);

function isValue(name: string, separator: string, scheme: string | undefined, value: string, before: string, title: boolean) {
  const authorization = /^authorization$/i.test(name);
  const mixed = /[a-z]/i.test(value) && /[\d_+/=!@#$%]/.test(value);
  const opaque = /^["'“‘]/.test(value) || code.test(value) || (/^pin$/i.test(name) && /^\d+$/.test(value)) ||
    (mixed && value.length >= 6) || value.length >= 24;
  if (separator.includes("=") || (separator.trim().toLowerCase() === "is" && (title || statesValue(value)))) return true;
  if (authorization && scheme && (separator.includes(":") || opaque || !/^token /i.test(scheme))) return true;
  if (separator.includes(":")) {
    const work = /\b(?:work|employment) $/i.test(before);
    return !authorization || opaque || (!work && !/^(?:not|required|needed|must|eligible|yes|no)[.,;:]?$/i.test(value));
  }
  const bearer = scheme ? /^bearer /i.test(scheme) : /^bearer$/i.test(name);
  if (bearer && !/^(?:tokens?|authentication|scheme|of)[.,;:]?$/i.test(value)) return true;
  if (authorization && !scheme && !separator.trim()) {
    if (/^(?:oauth|saml|oidc)\d+(?:\.\d+)?$/i.test(value)) return false;
    if (/\b(?:work|employment) $/i.test(before) && /^and\/or$/i.test(value)) return false;
  }
  return opaque;
}

// A title is not prose. Do not judge its words against a vocabulary. Longer labels and reversed
// assignments ("maple is the password") need a handover mark or a value with a distinctive shape.
const mark = /[:=]|\bis\b/i;
function titleWords(text: string) {
  return text.replace(/\S+/g, (word, at) => {
    if (looksGenerated(word)) return "";
    if (code.test(word) && !/\breq $/i.test(text.slice(Math.max(0, at - 4), at))) return "";
    return word;
  });
}

function titleLead(text: string) {
  const handover = mark.exec(text);
  if (!handover) return titleWords(text);
  const lead = text.slice(0, handover.index);
  if (/^is$/i.test(handover[0])) return titleWords(lead.slice(0, lead.trimEnd().lastIndexOf(" ") + 1));
  // A colon immediately before the name has no value between them.
  return titleWords(text.slice(handover.index + 1).trim() ? lead + " " : text);
}

function titleRemainder(text: string) {
  const found = label.exec(text);
  if (!found) return text;
  const before = text.slice(0, found.index), after = text.slice(found.index + found[0].length);
  if (/^authorization$/i.test(found[1]) && /^ and\/or [\p{L} -]+ is required\.?$/iu.test(after)) return text;
  const handover = mark.exec(after);
  const end = handover ? after.slice(0, handover.index) : after;
  return titleLead(before) + found[0] + titleWords(end);
}

function cutCredentials(text: string, title: boolean) {
  let kept = "", done = 0;
  for (const found of text.matchAll(credential)) {
    const [match, name, separator, scheme, value] = found, at = found.index;
    const before = text.slice(Math.max(0, at - 20), at);
    if (!isValue(name, separator, scheme, value, before, title)) continue;
    const lead = text.slice(done, at);
    if (!title && (code.test(lead) || looksGenerated(lead))) return "";
    kept += title ? titleLead(lead) : lead;
    const after = text.slice(at + match.length);
    // A later mark can introduce a second value without repeating the name. Check once, at the first cut.
    const anotherValue = title && !done && mark.test(after);
    done = at + match.length;
    if (anotherValue || !endsValue(value, after, before)) {
      if (!title) return "";
      done = text.length;
      break;
    }
  }
  const rest = (kept + text.slice(done)).replace(token, "");
  return title ? titleRemainder(rest) : rest;
}

// The value that reaches the end of a line and could go on in the next one.
export function valueRunsOn(line: string) {
  for (const { 0: match, 1: name, 2: separator, 3: scheme, 4: value, index } of line.matchAll(credential)) {
    const before = line.slice(Math.max(0, index - 20), index), after = line.slice(index + match.length);
    if (isValue(name, separator, scheme, value, before, false) && (!after || !endsValue(value, after, before))) return value + after;
  }
}

// "Log in with the API" and "key: maple" break inside the name. A label that ends the first line is not broken.
export function credentialAcross(first: string, second: string): Cut | undefined {
  for (const { 0: match, 2: separator, index } of (first + " " + second).matchAll(credential)) {
    if (index < first.length && index + match.length > first.length && /[:=]/.test(separator) &&
      !/[:=]/.test(first.slice(index))) return [index, 0];
  }
}

export const withoutCredentials = (text: string) => cutCredentials(text, true);

// Titles and company names skip this stricter check on the words around a credential.
export function hideCredentials(text: string) {
  const rest = cutCredentials(text, false);
  return couldHoldCredential(rest, names) ? "" : rest;
}
