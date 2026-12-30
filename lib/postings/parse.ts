import { parseFragment, type DefaultTreeAdapterTypes as Tree } from "parse5";

const excluded = new Set([
  "script", "style", "title", "meta", "link", "svg", "math", "template", "noscript",
  "nav", "footer", "aside", "form", "input", "button", "textarea", "select", "iframe",
  "object", "audio", "video", "picture", "canvas", "address", "dialog",
]);
const block = /^(p|div|section|article|main|header|blockquote|pre|li|ol|ul|dl|dt|dd|tr|table|h[1-6])$/;
const unsafe = /(?:\b(?:bearer|password|authorization|api[_ -]?key|access[_ -]?token|refresh[_ -]?token)\s*[:= ]|ww_submit_|sb_secret_|sk-[\w-]{15}|gh[pousr]_\w{10}|eyJ[\w-]{12}\.|-----BEGIN|ignore (?:all |any )?(?:previous|prior|above) instructions)/i;

// Markdown can start a new block after each list number. Escape the marker, not the digits.
const blockMarker = /^((?:\d+[.)] )*)((?:#{1,6}|[-+])(?= |$)|(?:- ?){3,}$|(?:_ ?){3,}$)/;

// Only visible text crosses the boundary. Never reuse HTML attributes or Markdown destinations.
export function cleanText(value: string) {
  let s = value.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/[\s\p{Cc}]+/gu, " ").trim();
  if (!s || unsafe.test(s)) return "";
  s = s.replace(/!?\[([^\]\[]{0,500})\]\([^)]*\)/g, "$1")
    .replace(/(?:https?:\/\/|mailto:|tel:|www\.)\S+/gi, "")
    .replace(/\S{1,120}\s*(?:@|\[at\])\s*\S+/gi, "")
    .replace(/(?:\+?\d[\s().-]*){10,15}/g, "")
    .replace(/\s+/g, " ").trim();
  if (!s || /[@<>]|%40|javascript:|data:text|[a-z0-9_-]{60}/i.test(s)) return "";
  return s.replace(/([\\\x60*[\]~|])/g, "\\$1")
    .replace(blockMarker, "$1\\$2");
}

function hidden(el: Tree.Element) {
  return el.attrs.some(({ name, value }) => name === "hidden" || name === "inert" ||
    (name === "aria-hidden" && value.toLowerCase() === "true") ||
    (name === "style" && /(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\s|;|$))/i.test(value)) ||
    (name === "class" && /(?:^|\s)(?:sr-only|hidden|visually-hidden)(?:\s|$)/i.test(value)));
}

export function descriptionMarkdown(input: string) {
  if (!input || input.length > 160_000) return "";
  const lines: string[] = [];
  let buffer = "", heading = false, strong = false, bullet = 0;
  function flush() {
    const raw = buffer.trim();
    const title = heading || (strong && raw.length < 100) || /^#{1,6}\s+/.test(raw);
    const list = bullet || (/^[-*•]\s/.test(raw) ? 1 : 0);
    const text = cleanText(raw.replace(/^#{1,6}\s+|^[-*•]\s+|^\*\*|\*\*$/g, ""));
    if (text && /[\p{N}\p{L}]/u.test(text)) {
      const prefix = list ? "  ".repeat(Math.min(list - 1, 3)) + "- " : title ? "## " : "";
      const line = prefix + text;
      if (line !== lines.at(-1)) {
        if (lines.length && !(list && /^\s*- /.test(lines.at(-1)!))) lines.push("");
        lines.push(line);
      }
    }
    buffer = "";
    strong = false;
    heading = false;
    bullet = 0;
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
    if (!("tagName" in node) || excluded.has(node.tagName) || hidden(node)) return;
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
  const html = /<\/?[a-z][^>]*>/i.test(input);
  if (html) {
    for (const child of parseFragment(input).childNodes) walk(child);
  } else {
    for (const line of input.split(/\r?\n/)) { buffer = line; flush(); }
  }
  flush();
  const body = lines.join("\n");
  return body.length <= 40_000 ? body : body.slice(0, 39_990).replace(/\n[^\n]*$/, "") + "\n\n…";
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
