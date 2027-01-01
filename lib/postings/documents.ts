import { descriptionMarkdown, savedDescription, unescapeText } from "./parse.ts";
import { matches, nextRequestOrder, scrape, sourceFor, type Document, type Snapshot, type Source, type SourceRow } from "./sources.ts";

// A null document means the board answered without this posting. Undefined means the board has not answered yet.
type Entry = { company: string; until: number; doc?: Document | null; answeredBy: number };
const day = 86_400_000;
const local = new Map<string, Entry>();
// A board rename requires a refresh, but not a separate history of answers and removals.
const entryKey = (row: SourceRow, src: Source) => JSON.stringify([row.id, src.board ? null : row.company, row.position, src.url]);

// Transient failures may use the last good copy. A posting the board dropped stays dropped until the board answers again.
function lastAnswer(row: SourceRow, key: string, seed: Snapshot) {
  const known = local.get(key)?.doc;
  if (known !== undefined) return known;
  return matches(seed[row.id], row) ? seed[row.id] : undefined;
}

// Rows always come from a fresh APPROVED query. A cached document cannot make a job visible.
export async function readDescriptions(rows: (SourceRow & { notes: string | null; reviewedBy: string | null })[], seed: Snapshot,
  load = scrape, now = Date.now()) {
  const docs = new Map<string, Document>();
  const refresh: SourceRow[] = [];
  const keys = new Map<string, string>();
  for (const row of rows) {
    // Board text never replaces a description, blank included, that the form saved and a reviewer approved.
    // Token submissions save no notes and catalog rows have no reviewer, so both still refresh.
    const src = row.reviewedBy && row.notes !== null ? undefined : sourceFor(row.contactUrl);
    if (!src) continue;
    const key = entryKey(row, src);
    keys.set(row.id, key);
    const cached = local.get(key);
    if (cached) {
      if (cached.company !== row.company || cached.until <= now) refresh.push(row);
      else if (cached.doc) docs.set(row.id, cached.doc);
      continue;
    }
    const saved = seed[row.id];
    if (matches(saved, row) && saved.company === row.company && now - Date.parse(saved.fetched) < day) docs.set(row.id, saved);
    else refresh.push(row);
  }
  if (refresh.length) {
    const loadOrder = nextRequestOrder();
    const fresh = await load(refresh);
    for (const row of refresh) {
      const sequence = fresh.started?.get(row.id) ?? loadOrder;
      const key = keys.get(row.id)!;
      const latest = local.get(key);
      // A search can wait on another board while a later read confirms a removal. A failed read confirms nothing.
      if (latest && latest.answeredBy > sequence) {
        if (latest.doc) docs.set(row.id, latest.doc);
        continue;
      }
      const failed = fresh.failed.has(row.id);
      const doc = fresh.docs[row.id] ?? (failed ? lastAnswer(row, key, seed) : null);
      if (doc) docs.set(row.id, doc);
      if (local.size >= 750) local.delete(local.keys().next().value!);
      const answeredBy = failed ? latest?.answeredBy ?? 0 : sequence;
      local.set(key, { company: row.company, doc, answeredBy, until: now + (failed ? 300_000 : day) });
    }
  }
  return rows.map(row => {
    const doc = docs.get(row.id);
    const body = doc?.body ?? (row.notes ? savedDescription(row.notes) : "");
    return { body, fetched: doc?.fetched, source: doc?.source };
  });
}

// Typed text has one bullet level, so a copy may lose a bullet's indent and still hold every line.
const withoutIndent = (body: string) => body.replace(/^ +(?=- )/gm, "");

// A new title breaks the source match, as does a new company name on a Y Combinator page.
// The copy loses Markdown escapes in the form, so paired tags can become markup and hide words.
// Refuse a save that would not read back whole.
export async function descriptionBeforeRename(row: SourceRow, renamed: Omit<SourceRow, "id">, seed: Snapshot, load = scrape):
  Promise<{ notes: string | null } | { status: number; error: string }> {
  const src = sourceFor(row.contactUrl);
  // Another link is another posting, which the old text may not describe.
  if (!src || src.url !== sourceFor(renamed.contactUrl)?.url) return { notes: null };
  // A board is not matched by company name, so its text still shows and can keep following the board.
  if (src.board && renamed.position === row.position) return { notes: null };
  const { docs, failed } = await load([row]);
  const doc = docs[row.id] ?? (failed.has(row.id) ? lastAnswer(row, entryKey(row, src), seed) : null);
  if (doc === undefined) {
    return { status: 502, error: "Could not read the description at the application link. Try again, or write one." };
  }
  if (!doc) return { notes: null };
  const notes = unescapeText(doc.body);
  if (withoutIndent(descriptionMarkdown(notes)) !== withoutIndent(doc.body)) {
    const field = renamed.position === row.position ? "company name" : "title";
    return { status: 422, error: `Could not copy the whole description from the application link. Write one to change the ${field}.` };
  }
  return { notes };
}
