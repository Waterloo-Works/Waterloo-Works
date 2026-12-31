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

export function withoutPhones(text: string) {
  return text.replace(number, (match, kept, phone) => {
    if (kept) return match;
    if (!phone || phone.startsWith("+") || phone.replace(/\D/g, "").length >= 10) return "";
    return match;
  });
}

const token = /(?:ww_submit_|sb_secret_|sk-[\w-]{15}|gh[pousr]_\w{10}|eyJ[\w-]{12}\.|[a-z0-9_-]{60})[^ ,;]*/gi;
const label = /(?:\*\*|["'])?\b(authorization|password|passwd|bearer|api[_ -]?key|(?:access|refresh)[_ -]?token)(?:\*\*|["'])?/;
// A label with no value yet. The following line is that value, including across a blank line.
export const isCredentialLabel = (line: string) => new RegExp(`^${label.source}\\s*[:=]\\s*$`, "i").test(line);
const assignedValue = /( *[:=] *(?:\*\* *)?| +is +| +)((?:bearer|basic|token) +)?("[^"]*"|'[^']*'|“[^”]*”|‘[^’]*’|[^ ,;]+)/;
const credential = new RegExp(label.source + assignedValue.source, "gi");

export function withoutCredentials(text: string) {
  return text.replace(credential, (match, name, separator, scheme, value, at) => {
    // Only Authorization introduces an auth scheme. “Bearer token validation” is prose.
    const authorization = /^authorization$/i.test(name);
    if (separator.includes("=")) return "";
    const mixed = /[a-z]/i.test(value) && /[\d_+/=!@#$%]/.test(value);
    const opaque = /^["'“‘]|^\d{6,}$/.test(value) || (mixed && value.length >= 6) || value.length >= 24;
    if (authorization && scheme && (separator.includes(":") || opaque || !/^token /i.test(scheme))) return "";
    if (separator.includes(":")) {
      const work = /\b(?:work|employment) $/i.test(text.slice(Math.max(0, at - 12), at));
      if (authorization && !opaque && (work || /^(?:not|required|needed|must|eligible|yes|no)[.,;:]?$/i.test(value))) return match;
      return "";
    }
    if (/^bearer$/i.test(name) && !scheme && !/^(?:tokens?|authentication|scheme|of)[.,;:]?$/i.test(value)) return "";
    // A role can appear in a field or in prose. A protocol name is not an assigned value.
    if (authorization && !scheme && !separator.trim() && /^(?:oauth|saml|oidc)\d+(?:\.\d+)?$/i.test(value)) return match;
    return opaque ? "" : match;
  }).replace(token, "");
}
