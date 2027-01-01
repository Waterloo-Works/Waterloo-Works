// Intent: a file a test loads behaves as it does on the site.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./loadTsx.ts";

test("a loaded file keeps what it spreads from a Set", () => {
  const { parseJobShortlist } = load<typeof import("./mcp/jobLinks.ts")>("@/lib/mcp/jobLinks");
  assert.deepEqual(parseJobShortlist("a,b,a"), ["a", "b"]);
});

test("a loaded file's error is an instance of its own class", () => {
  const { ImportError } = load<typeof import("./postings/jobFacts.ts")>("@/lib/postings/jobFacts");
  assert.ok(new ImportError("closed") instanceof ImportError);
});
