import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import { descriptionMarkdown } from "./parse.ts";

test("public job descriptions keep numbered lines without a visible backslash", () => {
  const lines = [
    "1. Design the tools",
    "2. Test the sensor firmware",
    "9) Review the field logs",
    "10) Publish the test report",
  ];
  const notes = lines.join("\n");
  const html = lines.map(line => `<p>${line}</p>`).join("");

  assert.deepEqual(descriptionMarkdown(notes).split(/\n+/), lines);
  assert.deepEqual(descriptionMarkdown(html).split(/\n+/), lines);
});

test("numbered job lines cannot turn literal text into headings, bullets or rules", () => {
  for (const [line, text] of [
    ["1. # Reports", "# Reports"],
    ["- 1. 2) ## Review", "## Review"],
    ["2) - Build", "- Build"],
    ["3. + Test", "+ Test"],
    ["4. ---", "---"],
    ["5. __ _", "__ _"],
  ]) {
    const html = renderToStaticMarkup(createElement(Markdown, { children: descriptionMarkdown(line) }));
    assert.ok(html.includes(`<li>${text}</li>`), html);
  }
});
