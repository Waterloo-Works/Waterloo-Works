import { writeFile, rename } from "node:fs/promises";
import { scrape, sourceFor, type SourceRow } from "../lib/postings/sources.ts";
import { jobIdPattern } from "../lib/mcp/jobLinks.ts";

// Use the public catalogue, without a database connection, account or model.
const rows: SourceRow[] = [];
let offset = 0;
for (;;) {
  const response = await fetch("https://waterloo.app/api/jobs?limit=50&offset=" + offset, {
    credentials: "omit", redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("Could not load approved jobs.");
  const page = await response.json();
  for (const row of page.results) {
    if (!jobIdPattern.test(row.id)) throw Error("Invalid public job ID.");
    rows.push({ id: row.id, company: row.company, position: row.position, contactUrl: row.applyUrl });
  }
  if (page.nextOffset === null) break;
  if (page.nextOffset !== offset + 50 || page.nextOffset > 10000) throw Error("Invalid pagination.");
  offset = page.nextOffset;
}
const { docs, failed, removed } = await scrape(rows);
const supported = rows.filter(j => sourceFor(j.contactUrl));
const missing = supported.filter(j => !docs[j.id] && !removed?.has(j.id));
console.log({ approved: rows.length, supported: supported.length, parsed: Object.keys(docs).length,
  failed: failed.size, removed: [...removed ?? []], missing: missing.map(j => j.id) });
if (!rows.length || missing.length) throw Error("Incomplete refresh. Previous snapshot unchanged.");
const path = "lib/postings/snapshot.generated.json";
await writeFile(path + ".tmp", JSON.stringify(docs), { mode: 0o600 });
await rename(path + ".tmp", path);
