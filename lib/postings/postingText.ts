// NFKC expands ½ and flattens raised digits. Mark the number boundaries first.
export function normalizePosting(value: string) {
  return value.replace(/\p{Cf}/gu, "")
    .replace(/(\p{Nd})(?=[¼½¾⅐-⅟↉])/gu, "$1 ")
    .replace(/[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, "^$&")
    .normalize("NFKC");
}

// Consume ISO dates and pay ranges before looking for phone groups. The form also
// runs this on a whole description, so separators must never match a line break.
const dateOrRange = /\d{4}-\d{2}-\d{2}|\d{4,7}(?:\.\d{1,2})? *- *\d{5,7}(?:\.\d{1,2})?/;
const northAmerican = /(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})(?: *[.-] *| ?)\d{3}(?: *[.-] *| ?)\d{4}/;
const international = /\+\d(?:[ ()-]{0,3}\d|\.\d){8,14}/;
const grouped = /\d{1,4}(?:[ .-]\d{2,4}){2,5}/;
const labeled = /(?<=\b(?:call|tel|phone|mobile|fax|text)[:. ]{1,3})\d{10,15}/;
const phones = [northAmerican, international, labeled, grouped].map(pattern => pattern.source).join("|");
const number = new RegExp(String.raw`(?<!\d)(?:(${dateOrRange.source})|(${phones})(?: *(?:ext\.?|x) *\d+)?)(?!\d)`, "gi");

export function withoutPhones(text: string) {
  return text.replace(number, (match, kept, phone) => {
    if (kept) return kept;
    return phone.startsWith("+") || phone.replace(/\D/g, "").length >= 10 ? "" : match;
  });
}

const token = /(?:ww_submit_|sb_secret_|sk-[\w-]{15}|gh[pousr]_\w{10}|eyJ[\w-]{12}\.|[a-z0-9_-]{60})[^ ,;]*/gi;
const label = /(?:\*\*|["'])?\b(authorization|password|bearer|api[_ -]?key|(?:access|refresh)[_ -]?token)(?:\*\*|["'])?/;
const assignedValue = /( *[:=] *(?:\*\* *)?| +)((?:bearer|basic) +)?("[^"]*"|'[^']*'|[^ ,;]+)/;
const credential = new RegExp(label.source + assignedValue.source, "gi");

export function withoutCredentials(text: string, title: boolean) {
  return text.replace(credential, (match, name, separator, scheme, value) => {
    // Explicit assignments and auth headers are sensitive even in a heading. A job title
    // like “Password Recovery Engineer” is never a space-delimited credential.
    if (scheme || separator.includes("=")) return "";
    const mixed = /[a-z]/i.test(value) && /[\d_+/=!@#$%]/.test(value);
    const opaque = /^["']|^\d{6,}$/.test(value) || (mixed && value.length >= 6) || value.length >= 24;
    if (title) return separator.includes(":") && opaque ? "" : match;
    if (separator.includes(":")) {
      if (/^authorization$/i.test(name) && /^(?:required|needed|must|eligible|yes|no)[.,;:]?$/i.test(value)) return match;
      return "";
    }
    if (/^bearer$/i.test(name) && !/^(?:tokens?|authentication|scheme|of)[.,;:]?$/i.test(value)) return "";
    return opaque ? "" : match;
  }).replace(token, "");
}
