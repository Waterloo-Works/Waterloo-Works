import { descriptionMarkdown, unescapeText } from "./parse.ts";
import { matches, scrape, sourceFor, type Document, type Snapshot, type SourceRow } from "./sources.ts";

type Entry = { until: number; doc?: Document };
const day = 86_400_000;
const local = new Map<string, Entry>();
const entryKey = (row: SourceRow, url: string) => JSON.stringify([row.id, row.company, row.position, url]);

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
    const key = entryKey(row, src.url);
    keys.set(row.id, key);
    const cached = local.get(key);
    if (cached && cached.until > now) {
      if (cached.doc) docs.set(row.id, cached.doc);
      continue;
    }
    const saved = seed[row.id];
    if (matches(saved, row) && now - Date.parse(saved.fetched) < day) docs.set(row.id, saved);
    else refresh.push(row);
  }
  if (refresh.length) {
    const fresh = await load(refresh);
    for (const row of refresh) {
      const failed = fresh.failed.has(row.id);
      const previous = local.get(keys.get(row.id)!)?.doc ?? seed[row.id];
      // Transient failures may use the last good copy. A successful delisting must not.
      const doc = fresh.docs[row.id] ?? (failed && matches(previous, row) ? previous : undefined);
      if (doc) docs.set(row.id, doc);
      if (local.size >= 750) local.delete(local.keys().next().value!);
      local.set(keys.get(row.id)!, { doc, until: now + (failed ? 300_000 : day) });
    }
  }
  return rows.map(row => {
    const doc = docs.get(row.id);
    const body = doc?.body ?? (row.notes ? descriptionMarkdown(row.notes) : "");
    return { body, fetched: doc?.fetched, source: doc?.source };
  });
}

// Board text is matched by title, so a new title loses it unless the save keeps a copy. The copy is a description
// field value, without Markdown escapes. Undefined means the board did not answer and no good copy is left.
export async function descriptionBeforeRename(row: SourceRow, contactUrl: string | null, seed: Snapshot, load = scrape) {
  const src = sourceFor(row.contactUrl);
  // Another link is another posting, which the old text may not describe.
  if (!src || src.url !== sourceFor(contactUrl)?.url) return null;
  const { docs, failed } = await load([row]);
  const previous = local.get(entryKey(row, src.url))?.doc ?? seed[row.id];
  const doc = docs[row.id] ?? (failed.has(row.id) && matches(previous, row) ? previous : undefined);
  if (doc) return unescapeText(doc.body);
  return failed.has(row.id) ? undefined : null;
}
