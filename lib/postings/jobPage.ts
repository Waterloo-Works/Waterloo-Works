// One role from an inert public page: its single JobPosting record, or else its visible title and body.
import type { DefaultTreeAdapterTypes as Tree } from "parse5";
import {
  attribute, decodeEntities, descriptionMarkdown, elements, markdown, parsePage, structuredData,
  visible, visibleText, type Posting,
} from "./parse.ts";
import {
  cashFromData, currencyContradicted, employment, fold, ImportError, notBasePay, periodContradicted, plain, saysClosed,
  type JobFacts, type Method,
} from "./jobFacts.ts";
import { checkLink, roleKey } from "./jobLink.ts";

const social = /(?:^|\.)(?:linkedin|facebook|twitter|x|instagram|youtube|wikipedia|wikidata|glassdoor|crunchbase|wellfound|indeed|lever|ashbyhq|greenhouse)\.(?:com|co|io|org)$/;
const generic = /^(?:(?:careers?|jobs?|open (?:roles|positions)|current openings)(?: (?:at|with) .{1,80})?|join (?:us|our team)|work with us|sign in|log in)$/i;
const jobSignals = /responsibilit|requirements?\b|qualifications?\b|what you(?:['’]ll| will)|about (?:the|this) (?:role|job|position|opportunity)|how to apply|apply (?:now|for this)/i;
const roleLink = /\/(?:jobs?|careers?|positions?|openings?|roles?)\/(?!(?:benefits|culture|life|teams?|how-we-hire[\w-]*|values|faq)\b)[^/?#]|[?&]gh_jid=\d/i;
const furniture = /(?:^|[\s_-])(?:cookie|consent|related|similar|breadcrumbs?|share|sharing|newsletter|subscribe|other-jobs|more-jobs|byline|document-?actions|syndication)(?:$|[\s_-])/i;

const separator = /\s+[|@·–—-]\s+|\s+at\s+/g;
const record = (value: unknown): Posting => value && typeof value === "object" && !Array.isArray(value) ? value as Posting : {};
const typed = (item: Posting, type: RegExp) => [item["@type"]].flat().some(name => typeof name === "string" && type.test(name));
const text = (value: unknown, max?: number) => typeof value === "string" ? plain(decodeEntities(value), max) : undefined;

// `listed` is the title a provider API already gave. Only then may a page that draws its heading with scripts
// agree through its job data.
export function readPage(html: string, url: URL, listed?: string, now = Date.now()): { job: JobFacts; method: Method } {
  const document = parsePage(html);
  if (!document) throw new ImportError("too-large");
  const all = elements(document);
  const body = all.find(el => el.tagName === "body");
  if (!body) throw new ImportError("unreadable");
  const shown = visibleText(body);
  if (saysClosed(shown) || url.searchParams.get("error") === "true") throw new ImportError("closed");

  if (all.some(el => el.tagName === "input" && attribute(el, "type")?.toLowerCase() === "password" && visible(el)))
    throw new ImportError("denied");

  const meta = (property: string) => all.find(el => el.tagName === "meta" && attribute(el, "property") === property);
  const canonical = all.find(el => el.tagName === "link" && attribute(el, "rel")?.toLowerCase() === "canonical");
  const ogUrl = meta("og:url");
  const declared = (canonical && attribute(canonical, "href")) || (ogUrl && attribute(ogUrl, "content"));
  if (declared && roleKey(declared, url) !== roleKey(url)) throw new ImportError("mismatch");

  const titleElement = all.find(el => el.tagName === "title");
  const documentTitle = titleElement ? visibleText(titleElement) : "";
  const socialTitle = meta("og:title");
  const headTitles = [documentTitle, (socialTitle && attribute(socialTitle, "content")) || ""].map(t => t.slice(0, 1_000));
  const shownHeadings = (tag: string) => all.filter(el => el.tagName === tag && visible(el))
    .map(el => visibleText(el).slice(0, 1_000));
  const h1 = all.filter(el => el.tagName === "h1" && visible(el));
  // A title matches a whole heading, or everything on one side of a separator in it, never a fragment of
  // a longer role name. The title may itself hold a separator, as in "Engineer - Platform | Acme".
  const sides = (heading: string) => [heading, ...heading.split(separator), ...Array.from(heading.matchAll(separator))
    .flatMap(cut => [heading.slice(0, cut.index), heading.slice(cut.index + cut[0].length)])];
  const matches = (headings: string[], title: string) =>
    headings.some(heading => sides(heading).some(side => fold(side) === fold(title)));
  const siteName = all.find(el => el.tagName === "meta" && attribute(el, "property") === "og:site_name");
  // The visible headline is the role, alone or beside the employer's or site's own name. Other words around
  // a separator make it a different role.
  const headed = (title: string, company: string) => {
    const names = [company, (siteName && attribute(siteName, "content")) || ""].filter(Boolean).map(fold);
    const decoration = (side: string) => names.some(name =>
      [name, name + " careers", "careers at " + name, "jobs at " + name].includes(fold(side)));
    const primary = [shownHeadings("h1"), shownHeadings("h2")].find(list => list.length);
    if (!primary) return listed !== undefined && fold(listed) === fold(title);
    return primary.some(heading => fold(heading) === fold(title) || Array.from(heading.matchAll(separator)).some(cut => {
      const before = heading.slice(0, cut.index), after = heading.slice(cut.index + cut[0].length);
      return (fold(before) === fold(title) && decoration(after)) || (fold(after) === fold(title) && decoration(before));
    }));
  };

  const data = structuredData(all);
  if (!data) throw new ImportError("too-large");
  const postings = data.filter(item => typed(item, /^JobPosting$/));
  if (postings.length > 1) throw new ImportError("mismatch");
  if (postings.length) {
    const posting = postings[0];
    const organization = employerOf(posting, data);
    const title = text(posting.title), company = text(organization.name, 120);
    if (!title || !company) throw new ImportError("unreadable");
    if (typeof posting.validThrough === "string" && expired(posting.validThrough, now)) throw new ImportError("closed");
    if (typeof posting.url === "string" && roleKey(posting.url, url) !== roleKey(url)) throw new ImportError("mismatch");
    const named = [...headTitles, shown,
      ...all.filter(el => el.tagName === "img").map(el => attribute(el, "alt") ?? ""),
      ...all.filter(el => attribute(el, "property") === "og:site_name").map(el => attribute(el, "content") ?? "")];
    // The employer must be named as whole words, somewhere besides the role's own title.
    const words = (value: string) => " " + fold(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
    const employer = words(company);
    if (!headed(title, company) || employer === "  " ||
        !named.some(s => words(s).replaceAll(words(title), " | ").includes(employer))) throw new ImportError("mismatch");

    let source = typeof posting.description === "string" ? posting.description : "";
    if (!/<[a-z]/i.test(source) && /&lt;/i.test(source)) source = decodeEntities(source);
    const description = descriptionMarkdown(source, true) || undefined;
    const cash = salary(posting.baseSalary);
    return { method: "structured-data", job: {
      title, company, description, applyUrl: url.href,
      companyUrl: homepage(company, organization) ?? homepage(company, record(posting.hiringOrganization)),
      location: location(posting),
      employmentType: employment(posting.employmentType),
      cash: !cash || notBasePay(title, description ?? "") || periodContradicted(cash, shown) ||
        currencyContradicted(cash, shown) ? undefined : cash,
    } };
  }

  const title = h1.length === 1 ? plain(visibleText(h1[0])) : undefined;
  if (!title || generic.test(title) || !matches(headTitles, title))
    throw new ImportError("not-one-job");
  const container = roleContainer(all, h1[0]);
  const isFurniture = (el: Tree.Element) => furniture.test((attribute(el, "class") ?? "") + " " + (attribute(el, "id") ?? ""));
  const outside = (el: Tree.Element) => {
    for (let node: Tree.ParentNode | null = el; node && "tagName" in node && node !== container; node = node.parentNode)
      if (node.tagName === "nav" || node.tagName === "footer" || node.tagName === "aside" || isFurniture(node)) return false;
    return true;
  };
  // Links to this role, such as its application form, are not other roles. An index page prefixes all of
  // its role links, so a shared path is not enough.
  const own = roleKey(url);
  const links = new Set(elements(container).filter(el => el.tagName === "a" && outside(el))
    .map(el => attribute(el, "href") ?? "").filter(href => roleLink.test(href))
    .map(href => roleKey(href, url)).filter(key => key !== own && !key.startsWith(own + "/appl")));
  if (links.size >= 2 || !jobSignals.test(visibleText(container))) throw new ImportError("not-one-job");
  const description = markdown(container.childNodes, el => el.tagName === "h1" || el.tagName === "header" || isFurniture(el));
  if (!description) throw new ImportError("unreadable");
  return { method: "page-text", job: { title, description, applyUrl: url.href } };
}

function roleContainer(all: Tree.Element[], heading: Tree.Element) {
  const mains = all.filter(el => (el.tagName === "main" || attribute(el, "role") === "main") && visible(el));
  if (mains.length === 1) return mains[0];
  let node = heading;
  while (node.parentNode && "tagName" in node.parentNode && node.tagName !== "body") {
    node = node.parentNode;
    if (node.tagName === "article" || visibleText(node).length >= 400) break;
  }
  return node;
}

function expired(value: string, now: number) {
  // A date without a time stays open through that day, in every time zone.
  const end = Date.parse(value) + (/^\d{4}-\d{2}-\d{2}$/.test(value) ? 36 * 3_600_000 : 0);
  return end < now;
}

// JSON-LD may give the employer only as an @id and describe that organization elsewhere on the page, whole or in
// parts. An @id is an address anyone can write, so it is compared and never fetched, and one shared by two names
// says nothing. Types cover the usual employers; any other kind stays unread rather than guessed. The parts and the
// posting's own reference are one organization, so every part's websites count, and the reference's when they give none.
function employerOf(posting: Posting, data: Posting[]) {
  const stated = record(posting.hiringOrganization), id = stated["@id"];
  if (stated.name !== undefined || typeof id !== "string") return stated;
  const parts = data.filter(item => item !== stated && item["@id"] === id && typed(item, /(?:Organization|Corporation|Business)$/));
  const names = new Set(parts.flatMap(part => part.name ?? []));
  if (names.size !== 1) return stated;
  const every = (key: string) => [...parts].reverse().flatMap(part => part[key] ?? []);
  return Object.assign({}, ...parts, { url: every("url"), sameAs: every("sameAs") }) as Posting;
}

// The stated website, or a profile link only when its domain is the employer's name.
function homepage(company: string, organization: Posting) {
  const letters = (value: string) => value.replace(/[^a-z0-9]/g, "");
  const name = letters(fold(company).replace(/[\s,]+(?:inc|llc|ltd|limited|corp|corporation|co|gmbh)\.?$/, ""));
  // The label an owner registers: before the suffix, or before a two-part suffix such as co.uk.
  const related = (host: string) => {
    const labels = host.split("."), at = /^(?:com?|net|org|ac|gov)$/.test(labels.at(-2) ?? "") ? -3 : -2;
    return name !== "" && letters(labels.at(at) ?? "") === name;
  };
  for (const [values, trusted] of [[organization.url, true], [organization.sameAs, false]] as const) {
    for (const value of [values].flat()) {
      const url = checkLink(value);
      if (url && !social.test(url.hostname) && (trusted || related(url.hostname))) return url.href;
    }
  }
}

function location(posting: Posting) {
  const places = new Set<string>();
  for (const place of [posting.jobLocation].flat()) {
    const address = record(place).address;
    if (typeof address === "string") { const value = text(address); if (value) places.add(value); continue; }
    const { addressLocality, addressRegion, addressCountry } = record(address);
    const parts = [addressLocality, addressRegion, record(addressCountry).name ?? addressCountry]
      .flatMap(part => text(part) ?? []);
    if (parts.length) places.add([...new Set(parts)].join(", "));
  }
  if (posting.jobLocationType === "TELECOMMUTE") places.add("Remote");
  if (places.size) return plain([...places].join("; "));
}

function salary(value: unknown) {
  if (Array.isArray(value) && value.length !== 1) return;
  const base = record([value].flat()[0]);
  const amount = record(base.value);
  const unit = String(amount.unitText ?? base.unitText ?? "").toUpperCase();
  const period = unit === "YEAR" || unit === "HOUR" ? unit : undefined;
  const fixed = amount.minValue === undefined && amount.maxValue === undefined ? amount.value : undefined;
  return cashFromData(amount.minValue ?? fixed, amount.maxValue ?? fixed, base.currency, period);
}
