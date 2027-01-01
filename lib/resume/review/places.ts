const fold = (name: string) => name.normalize("NFKD").replace(/[\p{M}.]/gu, "").toLowerCase();

const provinces = `Alberta, British Columbia, Manitoba, New Brunswick, Newfoundland and Labrador, Nova Scotia, Ontario,
Prince Edward Island, Quebec, Saskatchewan, Northwest Territories, Nunavut, Yukon`;
const states = `Alabama, Alaska, Arizona, Arkansas, California, Colorado, Connecticut, Delaware, Florida, Georgia, Hawaii,
Idaho, Illinois, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maine, Maryland, Massachusetts, Michigan, Minnesota,
Mississippi, Missouri, Montana, Nebraska, Nevada, New Hampshire, New Jersey, New Mexico, New York, North Carolina,
North Dakota, Ohio, Oklahoma, Oregon, Pennsylvania, Rhode Island, South Carolina, South Dakota, Tennessee, Texas, Utah,
Vermont, Virginia, Washington, West Virginia, Wisconsin, Wyoming`;
const regionNames = `${provinces}, ${states}, District of Columbia, England, Scotland, Wales`.split(/,\s+/);
const regions = new Set(regionNames.map(fold));
// "B.C." stands for British Columbia, and "N.A." in "Birch Bank, N.A." for no region.
const regionInitials = new Set(regionNames.map((name) => name.replace(/[^A-Z]/g, "")).filter((name) => name[1]));
const isCode = (name: string) => /^[A-Z]{2}$/.test(name) || regionInitials.has(name.replaceAll(".", ""));

// The runtime names every country in full and in short: "United Kingdom" and "UK".
function countryNames() {
  const names = new Set(["usa", "united states of america", "hong kong sar"]);
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  for (const style of ["long", "short"] as const) {
    const region = new Intl.DisplayNames(["en"], { type: "region", style, fallback: "none" });
    for (const a of letters) for (const b of letters) names.add(fold(region.of(a + b) ?? ""));
  }
  // Its list also holds an empty name and two employers.
  for (const name of ["", "un", "united nations", "european union"]) names.delete(name);
  return names;
}
const countries = countryNames();

const suffix = "inc|incorporated|ltd|limited|lt[ée]e|llc|llp|lp|plc|corp|corporation|gmbh";
// The comma in "Kite Works, Inc." joins one name. The one in "Developer, Limited Brands" does not.
export const commas = new RegExp(`,(?!\\s*(?:${suffix})\\.?\\s*(?:,|$))\\s+`, "i");
// Initials end a name too: "Kite Works S.A."
export const companyEnd = new RegExp(`\\b(?:${suffix}|co|bros)\\.?$|(?:\\b\\p{L}\\.){2,}$`, "iu");
export const school = /\b(?:university|college|institute|polytechnic|school|université)\b/i;
const cityLike = /^[\p{L} .’'-]{2,36}$/u;

// Takes the place off "Kite Works, Toronto, ON" and leaves nothing of "Toronto, ON". Without a province code,
// "Kite Works, Canada" and "Toronto, Canada" read alike, as do "Birch Bank, N.A." and "Boston, M.A.": `named` says to
// keep such a name.
export function withoutPlace(text: string, title: RegExp, named: boolean) {
  if (/^(?:remote|hybrid|on-?site)$/i.test(text)) return "";
  const names = text.replace(/\s*\((?:remote|hybrid|on-?site)\)$/i, "").split(commas);
  const endsIn = (places: Set<string>) => places.has(fold(names.at(-1) ?? ""));
  const metro = /\barea$/i.test(names.at(-1) ?? "");
  const country = endsIn(countries);
  if (country) names.pop();
  let code = false;
  while (names.length > 1 && isCode(names.at(-1)!)) code = !!names.pop();
  if (names.length === 2 && /^[A-Z]\.[A-Z]\.$/.test(names[1])) return named ? names.join(", ") : "";
  const province = code || endsIn(regions);
  if (province && !code) names.pop();
  if (!country && !province && !metro) return text;
  if (!country && !province) names.pop();
  if (!names.length) return named ? text : "";
  if (companyEnd.test(names.at(-1)!)) return names.join(", ");

  const [first] = names;
  const isSchool = school.test(first);
  const sure = !cityLike.test(first) || title.test(first) || (isSchool && !province);
  if (names.length === 1) return (code ? isSchool && named : sure || named) ? first : "";
  if (province || names.length > 2) return names.slice(0, -1).join(", ");
  // Two names before a country are an employer and its city, a title and its employer, or a city and its province.
  if (title.test(first)) return named ? names.join(", ") : first;
  return sure || named ? first : "";
}
