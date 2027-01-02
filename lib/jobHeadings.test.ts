import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "./loadTsx.ts";

// Node cannot load the icons, and the save button needs the visitor's saved list.
loaded["lucide-react"] = new Proxy({}, { get: () => () => null });
loaded["@/components/BookmarkButton"] = { __esModule: true, default: () => null };

// Source: beside the job list, where the title is an h2, a description's headings were h2 too.
for (const [place, title, onSelect] of [["the job's own page", 1, undefined], ["the pane beside the list", 2, () => {}]] as const) {
  test(`a description's headings are one level below the job title on ${place}`, () => {
    const job = { id: "firmware", position: "Firmware Intern", company: "Northwind", location: "Remote", contact: "", tags: [], attachments: [],
      createdAt: new Date(), notes: "## About the role\n\nBuild sensors.\n\n## Requirements" };
    const html = renderToStaticMarkup(createElement(load("@/components/job-search/JobDetail").JobDetail, { job, related: [], initialSaved: false, onSelect }));
    const headings = Array.from(html.matchAll(/<h(\d)[^>]*>([^<]*)/g), ([, level, words]) => [Number(level), words]);
    assert.deepEqual(headings, [[title, "Firmware Intern"], [title + 1, "About the role"], [title + 1, "Requirements"]]);
  });
}
