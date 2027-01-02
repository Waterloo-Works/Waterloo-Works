const fold = (name: string) => name.normalize("NFKD").replace(/[\p{M}.]/gu, "").toLowerCase();

const provinces = `Alberta, British Columbia, Manitoba, New Brunswick, Newfoundland and Labrador, Nova Scotia, Ontario,
Prince Edward Island, Quebec, Saskatchewan, Northwest Territories, Nunavut, Yukon`;
const states = `Alabama, Alaska, Arizona, Arkansas, California, Colorado, Connecticut, Delaware, Florida, Georgia, Hawaii,
Idaho, Illinois, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maine, Maryland, Massachusetts, Michigan, Minnesota,
Mississippi, Missouri, Montana, Nebraska, Nevada, New Hampshire, New Jersey, New Mexico, New York, North Carolina,
North Dakota, Ohio, Oklahoma, Oregon, Pennsylvania, Rhode Island, South Carolina, South Dakota, Tennessee, Texas, Utah,
Vermont, Virginia, Washington, West Virginia, Wisconsin, Wyoming`;
const regions = new Set(`${provinces}, ${states}, England, Scotland, Wales`.split(/,\s+/).map(fold));

// Both long and short names occur in exported resumes, e.g. “United Kingdom” and “UK”.
function countryNames() {
  const names = new Set(["usa", "united states of america", "hong kong sar"]);
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  for (const style of ["long", "short"] as const) {
    const region = new Intl.DisplayNames(["en"], { type: "region", style, fallback: "none" });
    for (const a of letters) for (const b of letters) names.add(fold(region.of(a + b) ?? ""));
  }
  // Exclude missing names and international organizations that can be employers.
  for (const name of ["", "un", "united nations", "european union"]) names.delete(name);
  return names;
}
const countries = countryNames();

const suffix = "inc|incorporated|ltd|limited|lt[ée]e|llc|llp|lp|plc|corp|corporation|gmbh|[ns]\\.a|a\\.[gs]|[bn]\\.v|l\\.p|p\\.c|k\\.[gk]|s\\.[el]";
// The comma in "Kite Works, Inc." joins one name. The one in "Developer, Limited Brands" does not.
export const commas = new RegExp(`,(?!\\s*(?:${suffix})\\.?\\s*(?:,|$))\\s+`, "i");
export const companyEnding = new RegExp(`\\b(?:${suffix}|company|labs|works|press|studio|group|co|bros)\\.?$`, "i");
const initials = /, [A-Z]\.[A-Z]\.?$/;
const cityLike = /^[\p{L} .’'-]{2,36}$/u;

// A country can qualify an employer. With a city and a known region, the whole column is a place.
export function locationColumn(text: string) {
  const names = text.split(commas);
  const country = countries.has(fold(names.at(-1)!));
  if (country) names.pop();
  if (names.length === 0) return true;
  if (names.length === 1) return /\barea$/i.test(names[0]);
  return country && names.length === 2 && regions.has(fold(names[1]));
}

export const mode = "(?:remote|hybrid|on[ -]?site|in[ -]person)";
// As in “Toronto, ON, Hybrid” and “Kite Works, Toronto, ON (Remote)”.
const modeEnding = new RegExp(`(?:,\\s*|\\s*\\()${mode}\\)?$`, "i");

type Part = { name: string; possible?: string };

// A two-letter region identifies the city before it. A country alone is less conclusive:
// “Kite Works, Canada” and “Toronto, Canada” have the same shape. Keep a possible name
// for the header to use only if no other line supplies the employer.
export function jobPart(text: string, title: RegExp, school: RegExp, directed: boolean): Part {
  const names = text.replace(modeEnding, "").split(commas);
  const endsIn = (places: Set<string>) => places.has(fold(names.at(-1) ?? ""));
  const country = endsIn(countries) && !endsIn(regions);
  if (country) names.pop();
  let code = false;
  while (names.length > 1 && /^[A-Z]{2}$/.test(names.at(-1)!.replaceAll(".", ""))) {
    names.pop();
    code = true;
  }
  const province = !code && endsIn(regions);
  const area = /\barea$/i.test(names.at(-1) ?? "");
  if (province || area) names.pop();
  const [first] = names;
  if (!first) return { name: "", possible: text };
  if (initials.test(names.at(-1)!)) {
    const name = names.join(", ");
    return directed || names.length > 1 ? { name } : { name: "", possible: name };
  }
  if (!code && !province && !country && !area) return { name: text };
  if (names.length > 1) {
    if (area || (names.length === 2 && (companyEnding.test(names[1]) || /^(?:[A-Z]\.){3,}$/.test(names[1])))) return { name: names.join(", ") };
    if (names.length === 2 && !code && !province && title.test(first)) return { name: first, possible: names[1] };
    if (names.length === 2 && !code && !province && !directed && !school.test(first) && !companyEnding.test(first) && cityLike.test(first)) {
      return { name: "", possible: first };
    }
    return { name: names.slice(0, -1).join(", ") };
  }
  // “Waterloo, ON” is a place, but “Director, H.R.” is a title.
  if (code && !school.test(first)) return { name: title.test(first) ? text : "" };
  if (directed || title.test(first) || !cityLike.test(first) || companyEnding.test(first) || (school.test(first) && !province && !code)) {
    return { name: first };
  }
  return { name: "", possible: first };
}
