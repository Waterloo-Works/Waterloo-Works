// One role from an inert public page: its single JobPosting record, or else its visible title and body.
import type { DefaultTreeAdapterTypes as Tree } from "parse5";
import {
  attribute, decodeEntities, descriptionMarkdown, elements, jobPostings, markdown, parsePage,
  visible, visibleText, type Posting,
} from "./parse.ts";
import { cashFrom, employment, fold, ImportError, notBasePay, plain, type JobFacts, type Method } from "./jobFacts.ts";
import { checkLink, roleKey } from "./jobLink.ts";

const closed = /no longer accepting applications|applications? (?:are|is) (?:now )?closed|(?:position|job|role) (?:has been|is now) (?:filled|closed)|(?:this|the) (?:job|position|role|posting|listing|opportunity) (?:has expired|is no longer (?:available|open|active))/i;
const social = /(?:^|\.)(?:linkedin|facebook|twitter|x|instagram|youtube|glassdoor|crunchbase|wellfound|indeed|lever|ashbyhq|greenhouse)\.(?:com|co|io)$/;
const generic = /^(?:careers?|jobs?|open (?:roles|positions)|current openings|join (?:us|our team)|work with us|sign in|log in)$/i;
const jobSignals = /responsibilit|requirements?\b|qualifications?\b|what you(?:['’]ll| will)|about (?:the|this) (?:role|job|position|opportunity)|how to apply|apply (?:now|for this)/i;
const roleLink = /\/(?:jobs?|careers?|positions?|openings?)\/[^?#]*(?:\d{4}|[a-f0-9]{8}-[a-f0-9]{4})|[?&]gh_jid=\d/i;
const furniture = /(?:^|[\s_-])(?:cookie|consent|related|similar|breadcrumbs?|share|sharing|newsletter|subscribe|other-jobs|more-jobs)(?:$|[\s_-])/i;

const record = (value: unknown): Posting => value && typeof value === "object" && !Array.isArray(value) ? value as Posting : {};
const text = (value: unknown, max?: number) => typeof value === "string" ? plain(decodeEntities(value), max) : undefined;

export function readPage(html: string, url: URL, now = Date.now()): { job: JobFacts; method: Method } {
  const document = parsePage(html);
  if (!document) throw new ImportError("too-large");
  const all = elements(document);
  const body = all.find(el => el.tagName === "body");
  if (!body) throw new ImportError("unreadable");
  const shown = visibleText(body);
  if (closed.test(shown) || url.searchParams.get("error") === "true") throw new ImportError("closed");

  const meta = (property: string) => all.find(el => el.tagName === "meta" && attribute(el, "property") === property);
  const canonical = all.find(el => el.tagName === "link" && attribute(el, "rel")?.toLowerCase() === "canonical");
  const ogUrl = meta("og:url");
  const declared = (canonical && attribute(canonical, "href")) || (ogUrl && attribute(ogUrl, "content"));
  if (declared && roleKey(declared, url) !== roleKey(url)) throw new ImportError("mismatch");

  const titleElement = all.find(el => el.tagName === "title");
  const documentTitle = titleElement ? visibleText(titleElement) : "";
  const socialTitle = meta("og:title");
  const headTitles = [documentTitle, (socialTitle && attribute(socialTitle, "content")) || ""];
  const h1 = all.filter(el => el.tagName === "h1" && visible(el));
  const headings = [...headTitles, ...all.filter(el => /^h[12]$/.test(el.tagName) && visible(el)).map(visibleText)];
  // A title matches a whole heading or a whole part of one, never a fragment of a longer role name.
  const headed = (title: string) => headings.some(h => [h, ...h.split(/\s+[|@·–—-]\s+|\s+at\s+/)]
    .some(part => fold(part) === fold(title)));

  const postings = jobPostings(all);
  if (postings.length > 1) throw new ImportError("not-one-job");
  if (postings.length) {
    const posting = postings[0];
    const organization = record(posting.hiringOrganization);
    const title = text(posting.title), company = text(organization.name, 120);
    if (!title || !company) throw new ImportError("unreadable");
    if (typeof posting.validThrough === "string" && expired(posting.validThrough, now)) throw new ImportError("closed");
    if (typeof posting.url === "string" && roleKey(posting.url, url) !== roleKey(url)) throw new ImportError("mismatch");
    const named = [...headTitles, shown,
      ...all.filter(el => el.tagName === "img").map(el => attribute(el, "alt") ?? ""),
      ...all.filter(el => attribute(el, "property") === "og:site_name").map(el => attribute(el, "content") ?? "")];
    if (!headed(title) || !named.some(s => fold(s).includes(fold(company)))) throw new ImportError("mismatch");

    let source = typeof posting.description === "string" ? posting.description : "";
    if (!/<[a-z]/i.test(source) && /&lt;/i.test(source)) source = decodeEntities(source);
    const description = descriptionMarkdown(source) || undefined;
    return { method: "structured-data", job: {
      title, company, description, applyUrl: url.href,
      companyUrl: homepage(organization.sameAs, organization.url),
      location: location(posting),
      employmentType: employment(posting.employmentType),
      cash: notBasePay(title, description ?? "") ? undefined : salary(posting.baseSalary),
    } };
  }

  if (all.some(el => el.tagName === "input" && attribute(el, "type")?.toLowerCase() === "password" && visible(el)))
    throw new ImportError("denied");
  const title = h1.length === 1 ? plain(visibleText(h1[0])) : undefined;
  if (!title || generic.test(title) || !headTitles.some(t => fold(t).includes(fold(title))))
    throw new ImportError("not-one-job");
  const container = roleContainer(all, h1[0]);
  const links = new Set(elements(container).filter(el => el.tagName === "a")
    .map(el => attribute(el, "href") ?? "").filter(href => roleLink.test(href) && roleKey(href, url) !== roleKey(url))
    .map(href => roleKey(href, url)));
  if (links.size >= 4 || !jobSignals.test(visibleText(container))) throw new ImportError("not-one-job");
  const description = markdown(container.childNodes, el => el.tagName === "h1" || el.tagName === "header" ||
    furniture.test((attribute(el, "class") ?? "") + " " + (attribute(el, "id") ?? "")));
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

function homepage(...values: unknown[]) {
  for (const value of values.flat()) {
    const url = checkLink(value);
    if (url && !social.test(url.hostname)) return url.href;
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
  return cashFrom(amount.minValue ?? fixed, amount.maxValue ?? fixed, base.currency, period);
}
