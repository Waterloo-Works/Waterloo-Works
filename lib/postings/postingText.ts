import { couldHoldCredential, endsValue, statesEligibility } from "./credentialWording.ts";

// NFKC expands ½ and flattens raised digits. Mark the number boundaries first.
export function normalizePosting(value: string) {
  return value.replace(/\p{Cf}/gu, "")
    .replace(/(\p{Nd})(?=[¼½¾⅐-⅟↉])/gu, "$1 ")
    .replace(/[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, "^$&")
    .normalize("NFKC");
}

// Ten or more digits in a row are a phone number unless they read as dates, amounts or a posting's own number.
// Separators must not join numbers on different lines in the posting form.
const year = String.raw`(?:19|20)\d{2}`;
const day = String.raw`(?:${year}[-. ](?:0?[1-9]|1[0-2])[-. ](?:0?[1-9]|[12]\d|3[01])|${year}-(?:0[1-9]|1[0-2])(?!-?\d)|(?:(?:0?[1-9]|[12]\d|3[01])[-. ]){2}${year})(?!\d)`;
const years = String.raw`${year}(?:(?: ?- ?| )${year})+`;
// Pay never starts with a zero, and a short amount needs a decimal point or two zeros, so a phone's groups do not pass.
const amount = String.raw`(?:(?:[1-9]\d{0,2}(?: \d{3}){1,2}|[1-9]\d{4,8}|[1-9]\d{1,2}00|${year})(?:\.\d{1,2})?|\d{1,4}\.\d{1,2})`;
const range = String.raw`${amount} *- *${amount}(?!-?\d)`;
// "Pay up to 120000 (2026)" and "Founded in 2025. 100 000 customers" hold two numbers each. More digits make it a phone.
const separate = String.raw`(?:${year}|${amount}(?<=0))(?:\. | ?\()(?:${year}|[1-9]\d{0,2}(?: \d{3})+)(?![ (.-]*\d)`;
const large = String.raw`[1-9]\d{0,2}0{9,}`;
// "Questions about the job: 020-7946-0958" names no posting number. A hyphen joins one only after its year.
const reference = String.raw`(?<=\b(?:(?:requisition|req|reference|ref)(?: (?:id|number|no|code))?|(?:job|posting|position|role)(?: (?:id|number|no|code)|(?= ?#)))` +
  String.raw`\.?[ :#]{1,3}(?:[a-z]{1,5}-)?)(?:${year}-\d+|[1-9]\d*)(?![ ().-]*\d)`;

// A date or pay range right after a whole number is not part of it.
const dateOrPay = String.raw` +\(?(?:${day}|${range})`;
const upTo = (digits: string, most: string) => `(?:${digits}{9,${most}}?(?=${dateOrPay})|${digits}{9,${most}})`;
const spaced = String.raw`(?:[ ()-]{0,3}\d|\.\d)`;
const labeled = String.raw`(?<=\b(?:call|tel|telephone|phone|mobile|cell|fax|text|whatsapp)[:. ]{1,3})\(?\d${upTo(spaced, "14")}`;
const gap = "(?: *[.-] *| ?)";
const northAmerican = String.raw`(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})${gap}(?:\(\d{3}\)|\d{3})${gap}(?:\d{4}|\((?!${year})\d{4}\))(?![.-]\d)`;
// "Salary: 60000. 226 555 0199" keeps its pay.
const beforePhone = String.raw`(?:${year}|${amount}(?<=0))(?=(?:\. | ?\(| (?=\())${northAmerican}(?!\d))`;
const international = String.raw`\+\(?\d(?:${spaced}{8,14}?(?=${dateOrPay})|${spaced}{8,14})`;
// "Team 12 2026-05-04" is a count and a date. No count starts with a zero or a plus.
const loose = String.raw`[ ().+-]*\d`;
const unlabeled = String.raw`(?:(?=\(?0|\+)\+?\(?\d${upTo(`(?:${loose})`, "")}|\(?\d(?:(?!${dateOrPay})${loose}){9,})`;
const number = new RegExp(String.raw`(?<!\d)(?:${labeled}|${northAmerican}|${international}|(${day}|${years}|${separate}|${beforePhone}|${large}|${reference})|(${range})|${unlabeled})` +
  String.raw`(?:(?<=\([\d .-]{1,20})\))?(?: *(?:ext\.?|x) *\d+)?(?!\d)`, "gi");

const paid = /(?:\b(?:pay|salary|compensation|wages?|base|rate|range|stipend|cad|usd|eur|gbp)\b|[$€£])[^\n.;\d]*$/i;
const payUnit = /^ *(?:cad|usd|eur|gbp|per|an? (?:year|hour)|annually|yearly|hourly|\/ ?(?:year|yr|hour|hr))\b/i;

// "43210-98765" is written like a pay range and like a phone number. The words beside it or round figures decide.
function readsAsAmounts(found: string, before: string, after: string) {
  const [low, high] = found.split("-").map(side => side.replace(/ /g, ""));
  if (Number(low) > Number(high)) return false;
  return [low, high].every(side => /00$|\.\d/.test(side)) || /\d \d{3}/.test(found) || paid.test(before) || payUnit.test(after);
}

export function withoutPhones(text: string) {
  return text.replace(number, (match, kept, amounts, at) => {
    if (kept) return match;
    if (!amounts) return "";
    const short = amounts.replace(/\D/g, "").length < 10;
    return short || readsAsAmounts(amounts, text.slice(Math.max(0, at - 40), at), text.slice(at + match.length)) ? match : "";
  });
}

const token = /(?:ww_submit_|sb_secret_|sk-[\w-]{15}|gh[pousr]_\w{10}|eyJ[\w-]{12}\.|[a-z0-9_-]{60})[^ ,;]*/gi;
const label = /(?:\*\*|["'])?\b(authorization|password|passwd|bearer|api[_ -]?key|(?:access|refresh)[_ -]?token)(?:\*\*|["'])?/;
// A label with no value on this line. A following one-word line is dropped; a sentence stays.
export const isCredentialLabel = (line: string) => new RegExp(`^${label.source}\\s*[:=]\\s*$`, "i").test(line);
const assignedValue = /( *[:=] *(?:\*\* *)?| +is +| +)((?:bearer|basic|token) +)?("[^"]*"|'[^']*'|“[^”]*”|‘[^’]*’|[^ ,;]+)/;
// Short words such as Token have ordinary uses, so they name a credential only as a label.
const otherLabel = /\b(?:passcode|client[_ -]?secret|api[_ -]?(?:secret|token)|(?:auth|session)[_ -]?token|(?:token|pin|(?:secret|access)[_ -]?key)(?=(?:\*\*|["'])? *[:=]))(?:\*\*|["'])?/;
const names = new RegExp(`(?:${label.source}|${otherLabel.source})`, "gi");
const credential = new RegExp(names.source + assignedValue.source, "gi");

// Cuts a recognized value out of its line. The line goes whole when the value's end is unclear, or when what is left
// still names a credential in words that could give one away.
export function withoutCredentials(text: string) {
  let unclear = false;
  const rest = text.replace(credential, (match, name, separator, scheme, value, at) => {
    // Enough to see how the value ends. Reading the whole rest for each name would make a long line slow.
    const after = text.slice(at + match.length, at + match.length + 200);
    // Only Authorization introduces an auth scheme. “Bearer token validation” is prose.
    const authorization = /^authorization$/i.test(name);
    const mixed = /[a-z]/i.test(value) && /[\d_+/=!@#$%]/.test(value) && !/^[a-z]+(?:\/[a-z]+)+[.,;:]?$/i.test(value);
    const quoted = /^(?:"[^"]*"|'[^']*'|“[^”]*”|‘[^’]*’)$/.test(value);
    const opaque = /^["'“‘]|^\d{6,}$/.test(value) || (mixed && value.length >= 6) || value.length >= 24;
    // One plain word may be the first of several, so only what follows can show where the value ends.
    const word = value.length > 64 || /^[^\p{L}\p{N}]*(?:\p{L}\p{Ll}*)?[^\p{L}\p{N}]*$/u.test(value);
    const cut = (single: boolean) => {
      if (!endsValue(value, after, quoted || (single && !word && !/^["'“‘]|[:=][^=]/.test(value)))) unclear = true;
      return "";
    };
    if (separator.includes("=")) return cut(opaque || !separator.includes(" "));
    if (authorization && scheme && (separator.includes(":") || opaque || !/^token /i.test(scheme))) return cut(true);
    if (separator.includes(":")) {
      const work = /\b(?:work|employment) $/i.test(text.slice(Math.max(0, at - 12), at));
      if (authorization && !opaque && (work || /^(?:not|required|needed|must|eligible|yes|no)[.,;:]?$/i.test(value) ||
          statesEligibility(value + after))) return match;
      return cut(opaque);
    }
    if (/^bearer$/i.test(name) && !scheme && !/^(?:tokens?|authentication|scheme|of)[.,;:]?$/i.test(value)) {
      if (word) unclear = true;
      return cut(true);
    }
    // A role can appear in a field or in prose. A protocol name is not an assigned value.
    if (authorization && !scheme && !separator.trim() && /^(?:oauth|saml|oidc)\d+(?:\.\d+)?$/i.test(value)) return match;
    return opaque ? cut(true) : match;
  }).replace(token, "");
  return unclear || couldHoldCredential(rest, names) ? "" : rest;
}
