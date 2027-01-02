// Titles and form fields use the lighter phone filter, with the same check for ambiguous pay ranges.
// Ten or more digits in a row are a phone number unless they read as dates, amounts or a posting's own number.
// Separators must not join numbers on different lines in the posting form.
import { withoutPhones, type Cut } from "./postingText.ts";

const year = String.raw`(?:19|20)\d{2}`;
const day = String.raw`(?:${year}[-. ](?:0?[1-9]|1[0-2])[-. ](?:0?[1-9]|[12]\d|3[01])|${year}-(?:0[1-9]|1[0-2])(?![ -]?\d)|(?:(?:0?[1-9]|[12]\d|3[01])[-. ]){2}${year})(?!\.?\d| \d{1,2}[ .]\d)`;
const years = String.raw`${year}(?:(?: ?- ?| )${year})+`;
// A four-digit upper bound can be the last part of a phone. Only keep odd amounts like 8250
// before an explicit term such as (2027) or (12 months).
const termAmount = String.raw`[1-9]\d{3}(?= \((?:${year}|\d{1,2} months?)\))`;
const amount = String.raw`(?:${termAmount}|(?:[1-9]\d{0,2}(?: \d{3}){1,2}|[1-9]\d{4,8}|[1-9]\d{1,2}00)(?:\.\d{1,2})?|\d{1,4}\.\d{1,2})`;
// In "60 000 - 519 555 0106" the second amount is the start of a phone. Only a date may follow a range, or a year or count,
// as in "60 000 - 80 000 2026", when the amount before it cannot start a phone.
const range = String.raw`${amount} *- *${amount}(?! *- *\(?\d|\.?\d)(?:(?! ?\(?\d)|(?= ?\(?${day})|` +
  String.raw`(?<= 000|\.\d{1,2}|- ?\d{4,6}|- ?\d{1,2} \d{3})(?= \(?(?:${year}|[1-9]\d?)(?![ .-]?\d)))`;
// "Pay up to 120000 (2026)" and "Founded in 2025. 100 000 customers" hold two numbers each. More digits make it a phone.
const separate = String.raw`(?:${year}|${amount}(?<=0))(?:\. | ?\()(?:${year}|[1-9]\d{0,2} \d{3}(?: \d{3}(?<=00))?)(?![ (.-]*\d)`;
const large = String.raw`[1-9]\d{0,2}0{9,}`;
// "Questions about the job: 020-7946-0958" names no posting number. A hyphen joins one only after its year.
const reference = String.raw`(?<=\b(?:(?:requisition|req|reference|ref)(?: (?:id|number|no|code))?|(?:job|posting|position|role)(?: (?:id|number|no|code)|(?= ?#)))` +
  String.raw`\.?[ :#]{1,3}(?:[a-z]{1,5}-)?)(?:${year}-\d+|[1-9]\d*)(?![ ().-]*\d)`;

// A date or pay range right after a whole number is not part of it.
const dateOrPay = String.raw` +\(?(?:${day}|${range})`;
const upTo = (digits: string, most: string) => `(?:${digits}{9,${most}}?(?=${dateOrPay})|${digits}{9,${most}})`;
const spaced = String.raw`(?:[ ()-]{0,3}\d|\.\d)`;
const phoneLabel = String.raw`\b(?:call|tel|telephone|phone|mobile|cell|fax|text|whatsapp)[:. ]{1,3}`;
const labeled = String.raw`(?<=${phoneLabel})\(?\d${upTo(spaced, "14")}`;
const gap = "(?: *[.-] *| ?)";
const northAmerican = String.raw`(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})${gap}(?:\(\d{3}\)|\d{3})${gap}(?:\d{4}|\((?!${year})\d{4}\))(?![.-]\d| \d{2})`;
// "Salary: 60000. 226 555 0199" keeps its pay.
const beforePhone = String.raw`(?:${year}|${amount}(?<=0))(?=(?:\. | ?\(| (?=\())${northAmerican}(?!\d))`;
const international = String.raw`\+\(?\d${spaced}{8,14}`;
// "Team 12 2026-05-04" is a count and a date. No count starts with a zero or a plus.
const loose = String.raw`[ ().+-]*\d`;
// "98765 43210 - 60000" is a phone and an amount, not a number and a pay range.
const beforeDash = String.raw`(?!${year} )\(?\d(?:[ ().]{0,3}\d){9,13} *-(?:${loose})+`;
const unlabeled = String.raw`(?:${beforeDash}|(?=\(?0|\+)\+?\(?\d${upTo(`(?:${loose})`, "")}|\(?\d(?:(?!${dateOrPay})${loose}){9,})`;
const number = new RegExp(String.raw`(?<!\d)(?:${labeled}|${northAmerican}|${international}|(${day}|${years}|${separate}|${beforePhone}|${large}|${reference})|(${range})|${unlabeled})` +
  String.raw`(?:(?<=\([\d .-]{1,20})\))?(?: *(?:ext\.?|x) *\d+)?(?!\d)`, "gi");

const payWord = String.raw`(?:\b(?:pay|salary|compensation|wages?|base|rate|range|stipend|cad|usd|eur|gbp)\b|[$€£])`;
const paid = new RegExp(String.raw`${payWord}[^\n.;\d]*$`, "i");
const adjacentPay = new RegExp(String.raw`${payWord} *(?::|is)? *$`, "i");
const payUnit = /^ *(?:cad|usd|eur|gbp|annually|yearly|hourly|(?:per |an? |\/ ?)(?:year|yr|hour|hr|annum))\b(?! (?:away|before|after)\b)/i;
const contact = /\b(?:reach|contact|message|text|ask|answer|questions?|call|phone)\b[^\n.;\d]*$/i;

// "43210-98765" is written like a pay range and like a phone number. The words beside it or round figures decide.
function readsAsAmounts(found: string, text: string, at: number) {
  const before = text.slice(Math.max(0, at - 60), at), after = text.slice(at + found.length, at + found.length + 40);
  const sides = found.split("-"), [low, high] = sides.map(side => side.replace(/ /g, ""));
  if (Number(low) > Number(high)) return false;
  if (/^\d{5} *- *\d{5}$/.test(found) && contact.test(before)) return adjacentPay.test(before) || payUnit.test(after);
  if ([low, high].every(side => /00$|\.\d/.test(side))) return true;
  // "12 030-12345678" groups only one side, so it is a count and a phone.
  const grouped = sides.filter(side => /\d \d{3}/.test(side)).length;
  return grouped === 2 || (!grouped && (paid.test(before) || payUnit.test(after)));
}

// The lighter field filter treats every five-digit pair as a range. Check those pairs here too.
export function hideTitlePhones(text: string) {
  return withoutPhones(text).replace(/\b\d{5} *- *\d{5}\b/g, (pair, at, line) => readsAsAmounts(pair, line, at) ? pair : "");
}

// What the title filter cuts goes as well. Both read the whole line, because a number one of them had cut in part would be
// too short for the other.
function blankPhones(text: string) {
  const blank = (phone: string) => "\0".repeat(phone.length), light = withoutPhones(text, blank);
  const strict = text.replace(number, (match, kept, amounts, at) => {
    const short = amounts?.replace(/\D/g, "").length < 10;
    return kept || short || (amounts && readsAsAmounts(amounts, text, at))
      ? match : blank(match);
  });
  return strict.replace(/[^]/g, (shown, at) => light[at] === "\0" ? "\0" : shown);
}
export const hidePhones = (text: string) => blankPhones(text).replaceAll("\0", "");

const afterLabel = new RegExp(phoneLabel + "$", "i");
const wholeNorthAmerican = /^(?:\+?1[ .-]?)?\(?[2-9]\d\d\)?[ .-]*[2-9]\d\d[ .-]*\d{4}$/;
// One line can end and the next can start with a year, a count or pay. Only what reads as half a phone joins them.
export function phoneAcross(first: string, second: string): Cut | undefined {
  if (!/\d[ ().\/-]*$/.test(first) || !/^[ ()+.\/-]*\d/.test(second)) return;
  const joined = first + " " + second, hidden = blankPhones(joined);
  // The end of a date or a pay range is no half of a phone.
  if (hidden[first.length] !== "\0" || /\d *-\0*$/.test(hidden.slice(0, first.length))) return;
  let start = first.length, end = start;
  while (hidden[start - 1] === "\0") start--;
  while (hidden[end] === "\0") end++;
  const before = first.slice(0, start), half = first.slice(start);
  const named = (afterLabel.test(before) || contact.test(before)) && !paid.test(before) && !payUnit.test(joined.slice(end));
  if (named || /^\(?[0+]|[-/] *$/.test(half) || wholeNorthAmerican.test(joined.slice(start, end))) return [start, joined.length - end];
}
