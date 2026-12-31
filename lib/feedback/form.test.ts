import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AuthSessionMissingError } from "@supabase/supabase-js";
import { load, loaded } from "../loadTsx.ts";

loaded["@/lib/actionError"] = {
  actionError: (_error: unknown, otherwise: string) => otherwise,
  outOfDateText: "This page is out of date. Copy your text, then reload.",
};
loaded["@/app/actions/feedback"] = { sendShownFeedback: async () => ({ status: "idle" }) };
loaded["@/components/ui/textarea"] = {
  Textarea: (props: Record<string, unknown>) => createElement("textarea", props),
};

const world = {
  session: () => ({ data: { user: { id: "me" } as { id: string } | null }, error: null as unknown }),
  saved: [] as { message: string; source: string; userId: string | null }[],
};
Object.assign(globalThis, { feedbackWorld: world });

const standIns: Record<string, string> = {
  "server-only": "",
  "next/navigation": "export const unstable_isUnrecognizedActionError = () => false;",
  "@/lib/feedback/store": "export const saveFeedback = async (note) => { globalThis.feedbackWorld.saved.push(note); };",
  "@/utils/supabase/server": "export const createClient = async () => ({ auth: { getUser: async () => globalThis.feedbackWorld.session() } });",
};

registerHooks({
  resolve(specifier, context, next) {
    if (specifier in standIns)
      return { url: "data:text/javascript," + encodeURIComponent(standIns[specifier]), shortCircuit: true };
    const path = specifier.startsWith("@/") ? new URL("../../" + specifier.slice(2), import.meta.url)
      : specifier.startsWith(".") && context.parentURL?.startsWith("file:") ? new URL(specifier, context.parentURL) : null;
    const source = path && new URL(path.href + ".ts");
    return source && existsSync(source) ? { url: source.href, shortCircuit: true } : next(specifier, context);
  },
});

const { sendShownFeedback } = await import("../../app/actions/feedback.ts");
const { FeedbackForm } = load<{ FeedbackForm: ComponentType<{ labelledBy: string; senderEmail: string | null; senderId: string | null }> }>(
  "@/app/(shell)/feedback/FeedbackForm",
);

function fields(html: string) {
  const shown = html.match(/name="shownAccount" value="([^"]*)"/);
  const message = html.match(/name="message"[^>]*>([^<]*)</);
  const data = new FormData();
  if (shown) data.set("shownAccount", shown[1]);
  if (message) data.set("message", message[1]);
  return { shown: shown?.[1], message: message?.[1] ?? "", data, html };
}

test("a rendered form shows the sender, and its fields refuse a switched account without saving", async () => {
  const note = "The robotics board is missing a city filter.";
  const html = renderToStaticMarkup(createElement(FeedbackForm, {
    labelledBy: "feedback-heading", senderEmail: "ada@uwaterloo.ca", senderId: "me",
  }));
  assert.match(html, /Sent as ada@uwaterloo\.ca/);
  const rendered = fields(html);
  assert.equal(rendered.shown, "me");
  assert.match(html, /<textarea[^>]*name="message"/);
  rendered.data.set("message", note);

  world.saved.length = 0;
  world.session = () => ({ data: { user: { id: "someone-else" } }, error: null });
  const refused = await sendShownFeedback({ status: "idle" }, rendered.data);
  assert.deepEqual(refused, {
    status: "error",
    error: "Could not match the account on this page. Check the sign-in in another tab, then try again.",
  });
  assert.equal(world.saved.length, 0);
  assert.match(html, /name="message"/);
  assert.doesNotMatch(html, /Thanks, we got it/);
  const switched = renderToStaticMarkup(createElement(FeedbackForm, {
    labelledBy: "feedback-heading", senderEmail: "other@uwaterloo.ca", senderId: "someone-else",
  }));
  assert.match(switched, /Sent as other@uwaterloo\.ca/);
  assert.equal(fields(switched).shown, "someone-else");

  world.session = () => ({ data: { user: null }, error: new AuthSessionMissingError() });
  const omitted = new FormData();
  omitted.set("message", note);
  const stale = await sendShownFeedback({ status: "idle" }, omitted);
  assert.equal(stale.status, "error");
  assert.equal(world.saved.length, 0);
});
