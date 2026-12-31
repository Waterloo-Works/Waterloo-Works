import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { AuthSessionMissingError } from "@supabase/supabase-js";

type SessionResult = {
  data: { user: { id: string } | null };
  error: unknown;
};

const world = {
  session: (): SessionResult => ({ data: { user: { id: "me" } }, error: null }),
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
const recovery = "Could not match the account on this page. Check the sign-in in another tab, then try again.";
const stale = "This page is out of date. Copy your text, then reload.";

function form(message: string, shown?: string) {
  const data = new FormData();
  data.set("message", message);
  if (shown !== undefined) data.set("shownAccount", shown);
  return data;
}

test("a note is saved only when the session matches the account the page showed", async () => {
  world.saved.length = 0;
  world.session = () => ({ data: { user: { id: "me" } }, error: null });
  const sent = await sendShownFeedback({ status: "idle" }, form("The robotics board is missing a city filter.", "me"));
  assert.deepEqual(sent, { status: "sent" });
  assert.deepEqual(world.saved, [{ message: "The robotics board is missing a city filter.", source: "web", userId: "me" }]);

  for (const session of [
    () => ({ data: { user: null }, error: new AuthSessionMissingError() }),
    () => ({ data: { user: null }, error: { message: "unreachable" } }),
    () => ({ data: { user: { id: "someone-else" } }, error: null }),
  ]) {
    world.saved.length = 0;
    world.session = session;
    const result = await sendShownFeedback({ status: "idle" }, form("Still the same note.", "me"));
    assert.deepEqual(result, { status: "error", error: recovery });
    assert.equal(world.saved.length, 0);
  }
});

test("a page that showed nobody saves a signed-out note only for a missing session", async () => {
  world.saved.length = 0;
  world.session = () => ({ data: { user: null }, error: new AuthSessionMissingError() });
  const sent = await sendShownFeedback({ status: "idle" }, form("No account on this page.", ""));
  assert.equal(sent.status, "sent");
  assert.equal(world.saved[0].userId, null);
  assert.equal(world.saved[0].message, "No account on this page.");

  for (const session of [
    () => ({ data: { user: null }, error: null }),
    () => ({ data: { user: null }, error: { message: "unreachable" } }),
    () => ({ data: { user: { id: "me" } }, error: null }),
  ]) {
    world.saved.length = 0;
    world.session = session;
    const held = await sendShownFeedback({ status: "idle" }, form("No account on this page.", ""));
    assert.deepEqual(held, { status: "error", error: recovery });
    assert.equal(world.saved.length, 0);
  }
});

test("a page that omits the account is not saved", async () => {
  world.saved.length = 0;
  world.session = () => ({ data: { user: { id: "me" } }, error: null });
  const held = await sendShownFeedback({ status: "idle" }, form("A note from an open page."));
  assert.deepEqual(held, { status: "error", error: stale });
  assert.equal(world.saved.length, 0);
});

test("a note of 2,000 characters is saved with line feeds, and 2,001 is not", async () => {
  world.saved.length = 0;
  world.session = () => ({ data: { user: { id: "me" } }, error: null });
  const saved = "Line one\n" + "b".repeat(1991);
  const sent = await sendShownFeedback({ status: "idle" }, form("Line one\r\n" + "b".repeat(1991), "me"));
  assert.equal(sent.status, "sent");
  assert.equal(saved.length, 2000);
  assert.equal(world.saved[0].message, saved);

  world.saved.length = 0;
  const refused = await sendShownFeedback({ status: "idle" }, form("Line one\r\n" + "b".repeat(1992), "me"));
  assert.equal(refused.status, "error");
  assert.equal(world.saved.length, 0);
});
