import { test } from "node:test";
import assert from "node:assert/strict";
import { feedbackMessage, feedbackText } from "./intake.ts";

test("a 2,000-character note keeps its line feeds, and 2,001 is refused", () => {
  const saved = "Line one\n" + "b".repeat(1991);
  const within = "Line one\r\n" + "b".repeat(1991);
  assert.equal(within.length, 2001);
  assert.equal(saved.length, 2000);
  assert.equal(feedbackText(within), saved);
  assert.equal(feedbackMessage.safeParse(within).data, saved);

  const over = "Line one\r\n" + "b".repeat(1992);
  assert.equal(feedbackText(over).length, 2001);
  assert.equal(feedbackMessage.safeParse(over).success, false);
  assert.notEqual(feedbackText(within), saved.replaceAll("\n", " "));
});
