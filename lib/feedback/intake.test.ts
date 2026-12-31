import { test } from "node:test";
import assert from "node:assert/strict";
import { feedbackMessage, feedbackText, maxFeedbackLength } from "./intake.ts";

test("each line-break pair counts as one before the length check", () => {
  const breaks = 20;
  const body = "a".repeat(maxFeedbackLength - breaks);
  const within = body.slice(0, 100) + "\r\n".repeat(breaks) + body.slice(100);
  assert.equal(within.length, maxFeedbackLength + breaks);
  assert.equal(feedbackText(within).length, maxFeedbackLength);
  assert.equal(feedbackMessage.safeParse(within).success, true);

  const over = body.slice(0, 100) + "\r\n".repeat(breaks + 1) + body.slice(100);
  assert.equal(feedbackText(over).length, maxFeedbackLength + 1);
  assert.equal(feedbackMessage.safeParse(over).success, false);
});
