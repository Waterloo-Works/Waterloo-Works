import { defaultTreeAdapter, html, Parser, parseFragment, type DefaultTreeAdapterTypes as Tree } from "parse5";
import { hideCredentials, normalizePosting, withoutAddresses, withoutCredentials } from "./postingText.ts";
import { hidePhones, hideTitlePhones } from "./publicPhones.ts";
import { credentialLines, cutAcross, withoutLinkAddress } from "./splitLines.ts";

const excluded = new Set([
  "script", "style", "title", "meta", "link", "svg", "math", "template", "noscript",
  "nav", "footer", "aside", "form", "input", "button", "textarea", "select", "iframe",
  "object", "audio", "video", "picture", "canvas", "address", "dialog",
]);
const block = /^(p|div|section|article|main|header|blockquote|pre|li|ol|ul|dl|dt|dd|tr|table|h[1-6])$/;
const unsafe = /-----BEGIN|ignore (?:all |any )?(?:previous|prior|above) instructions/i;

// Markdown can start a new block after each list number. Escape the marker, not the digits.
const blockMarker = /^((?:\d+[.)] )*)((?:#{1,6}|[-+])(?= |$)|(?:- ?){3,}$|(?:_ ?){3,}$)/;

// Keeps each link's label and drops its whole destination, brackets included. One pass: an expression for
// the same rescans to the end of the line from every unclosed link.
function labelsOnly(line: string) {
  let kept = "", done = 0, open = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "[") open = i;
    if (line[i] !== "]") continue;
    if (open >= 0 && line[i + 1] === "(") {
      const close = line.indexOf(")", i + 2);
      if (close < 0) break;
      kept += line.slice(done, open > done && line[open - 1] === "!" ? open - 1 : open) + line.slice(open + 1, i);
      done = close + 1;
      i = close;
    }
    open = -1;
  }
  return kept + line.slice(done);
}

// Direct Markdown fields bypass the description walker. Never copy their HTML
// attributes, or fall back to the original markup when parsing is refused.
function fieldText(value: string) {
  const text = withoutComments(value);
  const source = descriptionMarkup(text);
  if (!source) return text;
  const fragment = parseBounded(source, true);
  return fragment ? visibleText(fragment) : "";
}

export const cleanText = (value: string) => escapedText(fieldText(value));
export const publicTitle = (value: string) => publicText(fieldText(value), true);
export const cleanTitle = (value: string) => escapeMarkdown(publicTitle(value));

// Only what the page would decode too: a name needs its semicolon, so "R&D" and "a&copy" stay. A < is not markup here.
const decodeOnce = (text: string) => !text.includes("&") ? text
  : decodeEntities(text.replace(/&(?!#\d|#x[\da-f]|[a-z][a-z\d]*;)|</gi, mark => mark === "<" ? "&lt;" : "&amp;"));

// The line as a reader sees it. A page decodes character codes in Markdown, so the filters have to read past them first.
// One code can hide another, as in "&amp;#64;". A line that hides them deeper than anyone writes by accident is dropped.
export function readable(value: string) {
  for (let round = 0; round < 6; round++) {
    const text = decodeOnce(normalizePosting(value).replace(/[\s\p{Cc}]+/gu, " ").trim());
    if (text === value) return text;
    value = text;
  }
  return "";
}

function escapedText(value: string) {
  return escapeMarkdown(publicText(value, false));
}

function publicText(value: string, title: boolean) {
  const line = readable(value);
  if (!line || unsafe.test(line)) return "";
  const visible = withoutAddresses((title ? withoutCredentials : hideCredentials)(withoutLinkAddress(labelsOnly(line)))
    .replace(/(?:https?:\/\/|mailto:|tel:|www\.)\S+/gi, ""));
  const s = (title ? hideTitlePhones : hidePhones)(visible).replace(/\s+/g, " ").trim();
  return /%40|javascript:|data:text/i.test(s) || decodeOnce(s) !== s ? "" : s;
}

function escapeMarkdown(text: string) {
  return text.replace(/([\\\x60*[\]~|<>])/g, "\\$1")
    .replace(blockMarker, "$1\\$2");
}

function hidden(el: Tree.Element) {
  return el.attrs.some(({ name, value }) => name === "hidden" || name === "inert" ||
    (name === "aria-hidden" && value.toLowerCase() === "true") ||
    (name === "style" && /(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\s|;|$))/i.test(value)) ||
    (name === "class" && /(?:^|\s)(?:sr-only|hidden|visually-hidden)(?:\s|$)/i.test(value)));
}

// Comments can occur between plain list items; they are not evidence that the
// surrounding newlines should be collapsed as HTML whitespace.
const withoutComments = (input: string) => input.replace(/<!--[\s\S]*?(?:-->|$)/g, "");

const breakTag = /^(br|hr|wbr)$/;

// A phrase like <your favourite language> is also legal HTML with valueless attributes.
// Look for markup, not a particular spelling or punctuation of the phrase.
const attributeSyntax = /=|[\s/](?:hidden|inert)(?=[\s/]|$)|[\s/](?:aria|data)-/i;
const controlAttribute = /[\s/](?:disabled|checked|selected|multiple|readonly|required|type)(?=[\s/]|$)/i;

function bracketMention(tag: string, rest: string, input: string, at: number) {
  if (breakTag.test(tag) || /^(script|style|template|noscript|iframe|textarea)$/.test(tag)) return false;
  if (attributeSyntax.test(rest) || (excluded.has(tag) && controlAttribute.test(rest))) return false;
  if (rest.endsWith("/")) return !block.test(tag) && tag !== "title";
  if (rest.trim()) return true;
  if (tag === "title") return false;
  if (!block.test(tag) && !excluded.has(tag)) return true;

  // An indented <li> can open a list item without a closing tag. Scan only the indent, not the whole line per tag.
  while (at > 0 && /[ \t]/.test(input[at - 1])) at--;
  return at > 0 && input[at - 1] !== "\n";
}

function descriptionMarkup(input: string, allowMentions = false) {
  const end = input.lastIndexOf(">");
  if (end < 0) return;
  const paired = new Set(Array.from(input.matchAll(/<\/([a-z][\w:.-]*)\s*>/gi), tag => tag[1].toLowerCase()));
  let markup = paired.size > 0;
  const source = input.replace(/<([a-z][\w:.-]*)(?=[\s/>])([^<>]*)/gi, (open, name, rest, at) => {
    const tag = name.toLowerCase();
    const close = at + open.length;
    const bare = !rest && input[close] === ">";
    // Protect attached type arguments even inside HTML. An unclosed <Object>
    // would otherwise hide the rest of a listing as embedded content.
    if (bare && at > 0 && /\w/.test(input[at - 1]) && /^[A-Z]/.test(name) &&
        !paired.has(tag) && (tag === "object" || (!excluded.has(tag) && !breakTag.test(tag)))) {
      return "&lt;" + name;
    }
    if (allowMentions && !markup && bracketMention(tag, rest, input, at)) return open;
    if (at < end && (!bare || html.getTagID(tag) !== html.TAG_ID.UNKNOWN)) markup = true;
    return open;
  });
  if (markup) return source;
}

const tooManyTags = (text: string) => (text.match(/</g)?.length ?? 0) > 20_000;

// Markup past the parser's limits reads as nothing, which a caller must tell apart from empty text.
export function parses(input: string) {
  if (tooManyTags(input)) return false;
  const source = descriptionMarkup(withoutComments(input), true);
  return !source || !!parseBounded(source, true);
}

// `bounded` is for text read from a pasted link; saved listings keep every line they had.
function descriptionParts(input: string, bounded: boolean) {
  if (!input || input.length > 160_000 || (bounded && tooManyTags(input))) return [];
  const text = withoutComments(input);
  const source = descriptionMarkup(text, true);
  if (!source) return text.split(/\r?\n/);
  return bounded ? parseBounded(source, true)?.childNodes ?? [] : parseFragment(source).childNodes;
}

export function savedDescription(input: string) {
  return fullMarkdown(descriptionParts(input, false), "public");
}

// The poster and reviewer need the submitted wording. Public redaction can mistake package names for addresses.
export function submissionDescription(notes: string | null) {
  return fullMarkdown(descriptionParts(notes ?? "", false), "submission");
}

export function descriptionMarkdown(input: string, bounded = false) {
  return markdown(descriptionParts(input, bounded));
}

// Parsed nodes, or plain text lines. `skip` drops page furniture that is visible but not the role.
export function markdown(input: Tree.ChildNode[] | string[], skip?: (el: Tree.Element) => boolean) {
  const body = fullMarkdown(input, "public", skip);
  return body.length <= 40_000 ? body : body.slice(0, 39_990).replace(/\n[^\n]*$/, "") + "\n\n…";
}

function fullMarkdown(input: Tree.ChildNode[] | string[], audience: "public" | "submission", skip?: (el: Tree.Element) => boolean) {
  type Line = { prefix: string; text: string };
  const submission = audience === "submission", lines: Line[] = [], linesLost = credentialLines();
  let last: Line | undefined, buffer = "", adjacent = false, heading = false, strong = false, bullet = 0;
  function flush() {
    const raw = buffer.trim();
    const title = heading || (strong && raw.length < 100) || /^#{1,6}\s+/.test(raw);
    const list = bullet || (/^[-*•]\s/.test(raw) ? 1 : 0), follows = adjacent;
    // Bold alone is no heading here: a password is often bold.
    const marked = heading || !!list || /^#{1,6}\s+/.test(raw);
    buffer = "";
    strong = false;
    heading = false;
    bullet = 0;
    adjacent = !!raw;
    if (!raw) return;
    const prefix = list ? "  ".repeat(Math.min(list - 1, 3)) + "- " : title ? "## " : "";
    const unmarked = raw.replace(/^#{1,6}\s+|^[-*•]\s+|^\*\*|\*\*$/g, "");
    if (submission) {
      lines.push({ prefix, text: labelsOnly(unmarked) });
      return;
    }
    const line = readable(unmarked), lost = line ? linesLost(line, marked, follows) : 1;
    if (lost === 2) lines.at(-1)!.text = "";
    if (lost) return;
    const next = { prefix, text: publicText(line, false) };
    if (last && !marked) [last.text, next.text] = cutAcross(last.text, next.text);
    lines.push(next);
    if (next.text) last = next;
  }

  function walk(node: Tree.ChildNode, depth = 0, list = 0, bold = false) {
    if (depth > 48) return;
    if ("value" in node) {
      if (!node.value.trim() && !buffer) return;
      if (node.value.trim()) {
        if (!buffer.trim()) strong = bold;
        else if (!bold) strong = false;
        bullet = list;
      }
      buffer += node.value;
      return;
    }
    if (!("tagName" in node) || excluded.has(node.tagName) || hidden(node) || skip?.(node)) return;
    const tag = node.tagName;
    if (tag === "br" || tag === "hr") return flush();
    if (block.test(tag)) flush();
    if (/^h[1-6]$/.test(tag)) heading = true;
    if (tag === "td" || tag === "th") buffer += " ";
    for (const child of node.childNodes) {
      walk(child, depth + 1, list + (tag === "li" ? 1 : 0), bold || tag === "strong" || tag === "b");
    }
    if (block.test(tag)) flush();
  }
  for (const item of input) {
    if (typeof item === "string") { buffer = item; flush(); }
    else walk(item);
  }
  flush();
  const shown: string[] = [];
  for (const { prefix, text } of lines) {
    const line = prefix + escapeMarkdown(text);
    if (submission ? !text : !/[\p{N}\p{L}]/u.test(text) || line === shown.at(-1)) continue;
    if (shown.length && !(/^ *- $/.test(prefix) && /^\s*- /.test(shown.at(-1)!))) shown.push("");
    shown.push(line);
  }
  return shown.join("\n");
}

// Only the description of the exact JobPosting is eligible, never the surrounding page.
export function structuredDescription(page: string, expected: { url: string; title: string; company: string }) {
  const nodes = [...parseFragment(page).childNodes];
  while (nodes.length) {
    const node = nodes.pop()!;
    if (!("tagName" in node)) continue;
    if (node.tagName !== "script") { nodes.push(...node.childNodes); continue; }
    if (!node.attrs.some(a => a.name === "type" && a.value === "application/ld+json")) continue;
    const raw = node.childNodes[0];
    if (!raw || !("value" in raw)) continue;
    try {
      const json = JSON.parse(raw.value);
      for (const item of [json].flat().flatMap(j => j?.["@graph"] ?? j)) {
        if (item?.["@type"] === "JobPosting" && item.url === expected.url &&
            item.hiringOrganization?.name === expected.company && item.title?.trim() === expected.title.trim() &&
            typeof item.description === "string") return descriptionMarkdown(item.description);
      }
    } catch { /* Skip unrelated or malformed structured data. */ }
  }
  return "";
}

// Bounds parse5's quadratic cases: deep nesting, reconstructed formatting and many attributes on one tag.
// The attribute hook is internal to parse5; the parser-stall test fails if an upgrade drops it.
function parseBounded(html: string, fragment: true): Tree.DocumentFragment | undefined;
function parseBounded(html: string, fragment: false): Tree.Document | undefined;
function parseBounded(html: string, fragment: boolean) {
  if (tooManyTags(html)) return;
  let depth = 0, pushed = 0;
  const options = { treeAdapter: {
    ...defaultTreeAdapter,
    onItemPush() { if (++depth > 256 || ++pushed > 30_000) throw Error("Page too complex"); },
    onItemPop() { depth--; },
  } };
  const parser = fragment ? Parser.getFragmentParser<Tree.DefaultTreeAdapterMap>(null, options)
    : new Parser<Tree.DefaultTreeAdapterMap>(options);
  const tokenizer = parser.tokenizer as unknown as {
    currentToken: { attrs: unknown[] }; _createAttr(first: string): void;
  };
  const createAttribute = tokenizer._createAttr.bind(tokenizer);
  tokenizer._createAttr = first => {
    if (tokenizer.currentToken.attrs.length > 256) throw Error("Page too complex");
    createAttribute(first);
  };
  try { parser.tokenizer.write(html, true); } catch { return; }
  return fragment ? parser.getFragment() : parser.document;
}

export const parsePage = (html: string) => parseBounded(html, false);

export { unescapeText } from "./unescapeText.ts";

export function elements(root: Tree.ParentNode) {
  const found: Tree.Element[] = [];
  const stack = [...root.childNodes].reverse();
  while (stack.length) {
    const node = stack.pop()!;
    if (!("tagName" in node)) continue;
    found.push(node);
    for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]);
  }
  return found;
}

export const attribute = (el: Tree.Element, name: string) => el.attrs.find(a => a.name === name)?.value;

export function visible(el: Tree.Element) {
  for (let node: Tree.ParentNode | null = el; node && "tagName" in node; node = node.parentNode) {
    if (hidden(node) || ["template", "noscript", "svg"].includes(node.tagName)) return false;
  }
  return true;
}

export function visibleText(node: Tree.ParentNode): string {
  const parts: string[] = [];
  const stack: Tree.ChildNode[] = [...node.childNodes].reverse();
  while (stack.length) {
    const child = stack.pop()!;
    if ("value" in child) parts.push(child.value);
    else if ("tagName" in child && !hidden(child) &&
        !["script", "style", "template", "noscript", "svg"].includes(child.tagName)) {
      if (block.test(child.tagName) || child.tagName === "br") parts.push(" ");
      for (let i = child.childNodes.length - 1; i >= 0; i--) stack.push(child.childNodes[i]);
    }
  }
  return parts.join("").replace(/\s+/g, " ").trim();
}

// Character references in a JSON string or attribute, without reading it as markup.
export function decodeEntities(value: string) {
  if (!value.includes("&")) return value;
  const node = parseFragment("<textarea>" + value.replace(/<\/textarea/gi, "") + "</textarea>").childNodes[0];
  const text = node && "childNodes" in node ? node.childNodes[0] : undefined;
  return text && "value" in text ? text.value : "";
}

export type Posting = Record<string, unknown>;

// Every object in the page's JSON-LD, however deeply nested. Undefined when some of the markup could not be
// searched, since what was skipped might be a second or an expired role.
export function structuredData(all: Tree.Element[]) {
  const found: Posting[] = [];
  let seen = 0;
  for (const el of all) {
    if (el.tagName !== "script" || !attribute(el, "type")?.toLowerCase().startsWith("application/ld+json")) continue;
    const raw = el.childNodes[0];
    if (!raw || !("value" in raw)) continue;
    if (raw.value.length > 500_000) return;
    let json: unknown;
    try { json = JSON.parse(raw.value); } catch {
      if (raw.value.includes("JobPosting")) return;
      continue;
    }
    const queue: unknown[] = [json];
    while (queue.length) {
      const item = queue.pop();
      if (!item || typeof item !== "object") continue;
      if (++seen > 5_000) return;
      const node = item as Posting;
      if (!Array.isArray(item)) found.push(node);
      for (const value of Object.values(node)) if (value && typeof value === "object") queue.push(value);
    }
  }
  return found;
}
