import { couldHoldCredential, endsValue, looksGenerated, statesValue } from "./credentialWording.ts";

// NFKC expands ½ and flattens raised digits. Mark the number boundaries first.
export function normalizePosting(value: string) {
  return value.replace(/\p{Cf}/gu, "")
    .replace(/(\p{Nd})(?=[¼½¾⅐-⅟↉])/gu, "$1 ")
    .replace(/[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, "^$&")
    .normalize("NFKC");
}

// A literal @ needs a domain, not just a word on each side. The written-out (at) and
// [at] forms are already explicit; consume any spelled-out dot parts with the address.
const writtenAt = /[[({] ?at ?[\])}]/i;
const writtenDot = /[[({] ?dot ?[\])}]/i;
const domain = String.raw`(?:\[[\da-f:.]+\]|[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}]| \. | ?${writtenDot.source}| dot ))`;
const address = new RegExp(String.raw`<?[^\s<>@]{1,120} ?(?:@ ?(?=${domain})|${writtenAt.source} ?)` +
  String.raw`[^\s<>@,;]+(?: ?(?:${writtenDot.source} ?|dot |\. +)[^\s<>@,;]+)*>?`, "giu");
export function withoutAddresses(text: string) {
  text = text.replace(/&commat;|&#(?:0*64|x0*40);/gi, "@");
  if (!text.includes("@") && !writtenAt.test(text)) return text;
  // Title case in "Engineer @ Green Dot Corporation" isn't a spelled-out address.
  return text.replace(address, match => / @ \p{Lu}[\p{L}-]* Dot \p{Lu}/u.test(match) ? match : "");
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
const northAmerican = /(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})(?: *[.-] *| ?)\d{3}(?: *[.-] *| ?)\d{4}/;
const international = /\+\d(?:[ ()-]{0,3}\d|\.\d){8,14}/;
const grouped = /\d{1,4}(?:[ .-]\d{2,4}){2,5}/;
const slashed = /\+?\(?\d{1,5}\)? *\/ *\d(?:[ ()./-]{0,3}\d){4,13}/;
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

const token = /(?:ww_submit_|sb_secret_|sk-[\w-]{15}|gh[pousr]_\w{10}|eyJ[\w-]{12}\.|[a-z0-9_-]{60})[^ ,;]*/gi;
const longName = /authorization|password|passwd|bearer|passcode|client[_ -]?secret|api[_ -]?(?:key|secret|token)|(?:access|refresh|auth|session)[_ -]?token/;
// A bare "token" or "pin" also names ordinary things. Require an assignment or a code.
const shortName = /(?:token|pin|(?:secret|access)[_ -]?key)(?=(?:s|\d+)?(?:\*\*|["'])? *(?:[:=]|is\b|\d|(?:for|to) [^.!?;]{1,120}[:=]))/;
const label = new RegExp(String.raw`(?:\*\*|["'])?\b(${longName.source}|${shortName.source})(?:s|\d+)?\b(?:\*\*|["'])?`, "i");
const names = new RegExp(label.source, "gi");

// The value may be on the next nonblank line, including after a longer label or an HTML line break.
export function isCredentialLabel(line: string) {
  if (!/(?:[:=]|\bis)(?:\*\*)?$/i.test(line)) return false;
  const found = label.exec(line);
  return !!found && !/[.!?]\s/.test(line.slice(found.index));
}

// Do not scan past another opening quote: every unclosed quote would reread the rest of the line.
const assignedValue = /( *[:=] *(?:\*\* *)?| +is +| +)((?:bearer|basic|token) +)?("[^"]*"|'[^']*'|“[^“”]*”|‘[^‘’]*’|[^ ,;]+)/;
const credential = new RegExp(label.source + assignedValue.source, "gi");

// A year can be part of a work term, unlike an isolated code.
const code = /\b(?!(?:19|20)\d\d\b)\d{4,}\b/;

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
  if (/^bearer$/i.test(name) && !scheme && !/^(?:tokens?|authentication|scheme|of)[.,;:]?$/i.test(value)) return true;
  if (authorization && !scheme && !separator.trim()) {
    if (/^(?:oauth|saml|oidc)\d+(?:\.\d+)?$/i.test(value)) return false;
    if (/\b(?:work|employment) $/i.test(before) && /^and\/or$/i.test(value)) return false;
  }
  return opaque;
}

// A title is not prose. Do not judge its words against a vocabulary. Longer labels and reversed
// assignments ("maple is the password") need a handover mark or a value with a distinctive shape.
const mark = /[:=]|\bis\b/i;
function titleRemainder(text: string) {
  const found = label.exec(text);
  if (!found) return text;
  if (looksGenerated(text) || code.test(text)) return "";
  if (mark.test(text.slice(0, found.index))) return "";
  const after = text.slice(found.index + found[0].length);
  if (/^authorization$/i.test(found[1]) && /^ and\/or [\p{L} -]+ is required\.?$/iu.test(after)) return text;
  return mark.test(after) ? text.slice(0, found.index) : text;
}

function cutCredentials(text: string, title: boolean) {
  let kept = "", done = 0;
  for (const found of text.matchAll(credential)) {
    const [match, name, separator, scheme, value] = found, at = found.index;
    const before = text.slice(Math.max(0, at - 20), at);
    if (!isValue(name, separator, scheme, value, before, title)) continue;
    const lead = text.slice(done, at);
    if (code.test(lead) || looksGenerated(lead) || (title && mark.test(lead))) return "";
    kept += lead;
    done = at + match.length;
    // Only inspect a bounded tail. A long or ambiguous value takes the rest of a title with it.
    const after = text.slice(done, done + 200);
    if (text.length - done > 200 || (title && mark.test(after)) || !endsValue(value, after, before)) {
      if (!title) return "";
      done = text.length;
      break;
    }
  }
  const rest = (kept + text.slice(done)).replace(token, "");
  return title ? titleRemainder(rest) : rest;
}

export const withoutCredentials = (text: string) => cutCredentials(text, true);

// Only descriptions and non-title Markdown fields also drop lines with ambiguous wording.
export function hideCredentials(text: string) {
  const rest = cutCredentials(text, false);
  return couldHoldCredential(rest, names) ? "" : rest;
}
