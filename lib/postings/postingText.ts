import { couldHoldCredential, endsValue, statesEligibility } from "./credentialWording.ts";

// NFKC expands ½ and flattens raised digits. Mark the number boundaries first.
export function normalizePosting(value: string) {
  return value.replace(/\p{Cf}/gu, "")
    .replace(/(\p{Nd})(?=[¼½¾⅐-⅟↉])/gu, "$1 ")
    .replace(/[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, "^$&")
    .normalize("NFKC");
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
const phones = [northAmerican, international, grouped].map(pattern => pattern.source).join("|");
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
const label = /(?:\*\*|["'])?\b(authorization|password|passwd|bearer|api[_ -]?key|(?:access|refresh)[_ -]?token)(?:\*\*|["'])?/;
// A label with no value on this line. A following one-word line is dropped; a sentence stays.
export const isCredentialLabel = (line: string) => new RegExp(`^${label.source}\\s*[:=]\\s*$`, "i").test(line);
const assignedValue = /( *[:=] *(?:\*\* *)?| +is +| +)((?:bearer|basic|token) +)?("[^"]*"|'[^']*'|“[^”]*”|‘[^’]*’|[^ ,;]+)/;
const titleCredential = new RegExp(label.source + assignedValue.source, "gi");
// Short words such as Token have ordinary uses, so they name a credential only as a label.
const otherLabel = /\b(?:passcode|client[_ -]?secret|api[_ -]?(?:secret|token)|(?:auth|session)[_ -]?token|(?:token|pin|(?:secret|access)[_ -]?key)(?=(?:\*\*|["'])? *[:=]))(?:\*\*|["'])?/;
const names = new RegExp(`(?:${label.source}|${otherLabel.source})`, "gi");
const credential = new RegExp(names.source + assignedValue.source, "gi");

// Cuts a recognized value out of its line. The line goes whole when the value's end is unclear, or when what is left
// still names a credential in words that could give one away. A title only loses the value, because a dropped title takes
// the job's whole Markdown page with it.
export function withoutCredentials(text: string, title = false) {
  let unclear = false;
  const rest = text.replace(title ? titleCredential : credential, (match, name, separator, scheme, value, at) => {
    // Enough to see how the value ends. Reading the whole rest for each name would make a long line slow.
    const after = text.slice(at + match.length, at + match.length + 200);
    // Only Authorization introduces an auth scheme. “Bearer token validation” is prose.
    const authorization = /^authorization$/i.test(name);
    const mixed = /[a-z]/i.test(value) && /[\d_+/=!@#$%]/.test(value) &&
      (title || !/^[a-z]+(?:\/[a-z]+)+[.,;:]?$/i.test(value));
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
          (!title && statesEligibility(value + after)))) return match;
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
  return !title && (unclear || couldHoldCredential(rest, names)) ? "" : rest;
}
