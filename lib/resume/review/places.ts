const fold = (name: string) => name.normalize("NFKD").replace(/[\p{M}.]/gu, "").toLowerCase();

const provinces = `Alberta, British Columbia, Manitoba, New Brunswick, Newfoundland and Labrador, Nova Scotia, Ontario,
Prince Edward Island, Quebec, Saskatchewan, Northwest Territories, Nunavut, Yukon`;
const states = `Alabama, Alaska, Arizona, Arkansas, California, Colorado, Connecticut, Delaware, Florida, Georgia, Hawaii,
Idaho, Illinois, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maine, Maryland, Massachusetts, Michigan, Minnesota,
Mississippi, Missouri, Montana, Nebraska, Nevada, New Hampshire, New Jersey, New Mexico, New York, North Carolina,
North Dakota, Ohio, Oklahoma, Oregon, Pennsylvania, Rhode Island, South Carolina, South Dakota, Tennessee, Texas, Utah,
Vermont, Virginia, Washington, West Virginia, Wisconsin, Wyoming`;
const regions = new Set(`${provinces}, ${states}, England, Scotland, Wales`.split(/,\s+/).map(fold));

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

const suffix = "inc|incorporated|ltd|limited|lt[ée]e|llc|llp|lp|plc|corp|corporation|gmbh|s\\.a|n\\.a|b\\.v|l\\.p";
// The comma in "Kite Works, Inc." joins one name. The one in "Developer, Limited Brands" does not.
export const commas = new RegExp(`,(?!\\s*(?:${suffix})\\.?\\s*(?:,|$))\\s+`, "i");
// Initials end a name too: "Kite Works S.A."
export const companyEnd = new RegExp(`\\b(?:${suffix}|co|bros)\\.?$|(?:\\b\\p{L}\\.){2,}$`, "iu");
// Ends "Skyline Motors, S.A." and "Adelaide, S.A." alike.
export const initials = /, [A-Z]\.[A-Z]\.?$/;
export const school = /\b(?:university|college|institute|polytechnic|school|université)\b/i;
const cityLike = /^[\p{L} .’'-]{2,36}$/u;

const namesIn = (text: string) => text.replace(/\s*\((?:remote|hybrid|on-?site)\)$/i, "").split(commas);

// "Toronto, Ontario, Canada", "Toronto, Ontario", "Greater Toronto Area" and "Singapore" hardly ever name an employer.
// "Toronto, Canada" reads like "Kite Works, Canada".
export function isWholePlace(text: string) {
  const names = namesIn(text);
  const isRegion = (name: string) => regions.has(fold(name));
  const isCountry = (name: string) => countries.has(fold(name));
  // Georgia is both, and after a city it is the state.
  if (names.length > 1 && isCountry(names.at(-1)!) && !isRegion(names.at(-1)!)) names.pop();
  const [first, region] = names;
  return region ? isRegion(region) : isRegion(first) || isCountry(first) || /\barea$/i.test(first);
}

// Takes the place off "Kite Works, Toronto, ON" and leaves nothing of "Toronto, ON". Without a province code,
// "Kite Works, Canada" and "Toronto, Canada" read alike, as do "Skyline Motors, S.A." and "Adelaide, S.A.": `named`
// says to keep such a name.
export function withoutPlace(text: string, title: RegExp, named: boolean) {
  if (/^(?:remote|hybrid|on-?site)$/i.test(text)) return "";
  const names = namesIn(text);
  const endsIn = (places: Set<string>) => places.has(fold(names.at(-1) ?? ""));
  const metro = /\barea$/i.test(names.at(-1) ?? "");
  const country = endsIn(countries);
  if (country) names.pop();
  let code = false;
  while (names.length > 1 && /^[A-Z]{2}$/.test(names.at(-1)!.replaceAll(".", ""))) code = !!names.pop();
  if (initials.test(names.at(-1)!)) return named ? names.join(", ") : "";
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
