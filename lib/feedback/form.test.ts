import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "../loadTsx.ts";

loaded["@/lib/actionError"] = {
  actionError: (_error: unknown, otherwise: string) => otherwise,
  outOfDateText: "This page is out of date. Copy your text, then reload.",
};
loaded["@/app/actions/feedback"] = { sendShownFeedback: async () => ({ status: "idle" }) };
loaded["@/components/ui/textarea"] = {
  Textarea: (props: Record<string, unknown>) => createElement("textarea", props),
};

const { FeedbackForm } = load<{ FeedbackForm: ComponentType<{ labelledBy: string; senderEmail: string | null; senderId: string | null }> }>(
  "@/app/(shell)/feedback/FeedbackForm",
);

test("a rendered form shows the sender, the account marker and the note box", () => {
  const html = renderToStaticMarkup(createElement(FeedbackForm, {
    labelledBy: "feedback-heading", senderEmail: "ada@uwaterloo.ca", senderId: "me",
  }));
  assert.match(html, /Sent as ada@uwaterloo\.ca/);
  assert.match(html, /name="shownAccount" value="me"/);
  assert.match(html, /<textarea[^>]*name="message"/);
});
