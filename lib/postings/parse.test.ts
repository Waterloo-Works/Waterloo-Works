import assert from "node:assert/strict";
import { test } from "node:test";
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
