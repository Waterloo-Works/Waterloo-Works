import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { filterDirectory, filtersFrom } from "../search/directory.ts";
import { descriptionMarkdown } from "./parse.ts";

// Public search must show the posting's full description without shipping private notes.
test("search and related jobs never expose the approved row's raw notes", async () => {
  const job = {
    id: "tools", company: "Snowdrop Tools", position: "Developer", tags: [], attachments: [],
    reviewedBy: "reviewer", contactUrl: null, updatedAt: new Date(),
    notes: "Build tools for winter road crews.\n\nPassword: snowExample984!\n\nPhone: 416-555-0136\n\nWrite Python tests for each new route.",
  };
  const routes = Array.from({ length: 650 }, (_, i) =>
    `Route ${i + 1}: check road closures and update the detour before the morning shift.`).join("\n");
  const long = { ...job, id: "routes", notes: `Use A* pathfinding and List<Object>.\n${routes}\nPassword: winterExample723!\nCheck the final route.` };
  const rows = [job, { ...job, id: "maps", position: "Designer", notes: "Design maps.\n\nPassword: mapExample834!" }, long];
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name === "@/utils/prisma" || name === "./postings/snapshot.generated.json") {
        const source = name === "@/utils/prisma" ? `export const prisma = {
          job: { findMany: async () => ${JSON.stringify(rows)}.map(job => ({ ...job, updatedAt: new Date(job.updatedAt) })) },
          company: { findMany: async () => [] },
        }` : "export default {}";
        return { url: "data:text/javascript," + encodeURIComponent(source), shortCircuit: true };
      }
      return next(context.parentURL?.endsWith("/publicListings.ts") && name.startsWith(".") ? name + ".ts" : name, context);
    },
  });
  try {
    const { searchDirectory, publicJobs, publicPosting } = await import("../publicListings.ts");
    const search = await searchDirectory();
    const posting = await publicPosting(job.id);
    assert.ok(posting);
    assert.equal(search[0].notes, posting.job.notes);
    assert.match(search[0].notes ?? "", /Build tools for winter road crews\.[\s\S]*Write Python tests for each new route\./);
    assert.equal(posting.related[0].id, "maps");
    assert.doesNotMatch(JSON.stringify([search, posting, await publicJobs()]), /snowExample984|416-555-0136|mapExample834|winterExample723/);

    // Saved descriptions keep their last paragraph; external imports still have a size limit.
    const body = search[2].notes ?? "";
    assert.equal(body, (await publicPosting(long.id))?.job.notes);
    assert.ok(descriptionMarkdown(long.notes, true).length <= 40_000);
    const matches = (q: string) => filterDirectory(search, filtersFrom(new URLSearchParams({ q }))).map(row => row.id);
    assert.deepEqual({
      closing: body.indexOf("Check the final route.") > 40_000,
      pathfinding: matches("A*"), generics: matches("List<Object>"),
    }, { closing: true, pathfinding: [long.id], generics: [long.id] });
  } finally {
    hooks.deregister();
  }
});
