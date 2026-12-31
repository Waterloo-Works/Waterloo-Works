// Intent: a job list with nothing in it shows nothing in its place. Only a search or filter says that nothing matches.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "./loadTsx.ts";

let search = "";
loaded["next/navigation"] = { usePathname: () => "/", useSearchParams: () => new URLSearchParams(search) };
loaded["@/lib/publicListings"] = { publicJobs: async () => [], publicCompanies: async () => [] };
loaded["@/app/actions/bookmarks"] = {};
// Node cannot load the icons, and an empty list draws none.
loaded["lucide-react"] = {};

function board(address: string) {
  search = address;
  const { BoardList } = load("@/app/labs/board/BoardList");
  return renderToStaticMarkup(createElement(BoardList, { jobs: [], saved: new Set() }));
}

test("All jobs shows only its heading and links when there are no jobs", async () => {
  const html = renderToStaticMarkup(await load("@/app/(shell)/jobs/page").default());
  assert.equal(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), "All jobs Filter roles For agents");
});

test("the Board shows no count, message or box when there are no jobs", () => {
  assert.doesNotMatch(board(""), /<h2|opening/);
});

test("the Board says when a search or filter matches no job", () => {
  for (const address of ["q=welder", "city=Remote", "type=INTERNSHIP"]) {
    assert.match(board(address), /0 openings.*Clear filters.*<h2[^>]*>No jobs match those filters<\/h2>.*Show all openings/s);
  }
});
