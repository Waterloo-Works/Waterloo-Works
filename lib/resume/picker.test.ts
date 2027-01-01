// Intent: the keyboard reaches the resume picker once, on a control a screen reader can name.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "../loadTsx.ts";

// Node cannot load the icons.
loaded["lucide-react"] = Object.fromEntries(["Check", "ExternalLink", "FileText", "LoaderCircle", "Search", "Upload"].map(name => [name, () => null]));

function picker(resumeUrl: string, disabled = false) {
  const { ResumeUploader } = load("@/components/profile/ResumeUploader");
  const html = renderToStaticMarkup(createElement(ResumeUploader, {
    current: { skills: [], resumeUrl, resumeFileName: "spring.pdf" }, pending: null, disabled, onReview() {}, onStage() {},
  }));
  const stops = html.match(/<[^>]* tabindex="0"[^>]*>/g) ?? [];
  const caption = stops[0]?.match(/aria-labelledby="([^"]+)"/)?.[1];
  return { stops, name: html.split(`id="${caption}"`)[1]?.match(/>([^<]+)</)?.[1] };
}

test("the file input is the drop area's one tab stop, named by its caption", () => {
  for (const [saved, caption] of [["", "Choose or drop a resume"], ["/spring.pdf", "Replace resume"]]) {
    const { stops, name } = picker(saved);
    assert.equal(stops.length, 1);
    assert.match(stops[0], /^<input [^>]*type="file"/);
    assert.equal(name, caption);
  }
});

test("the picker cannot be opened while the profile is saving", () => {
  const { stops } = picker("", true);
  assert.equal(stops.length, 1);
  assert.match(stops[0], / disabled=""/);
});
