import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { maxFeedbackLength } from "./intake.ts";

const world = {
  session: () => ({ data: { user: { id: "me" } }, error: null as { message: string } | null }),
  saved: [] as { message: string; source: string; userId: string | null }[],
};
Object.assign(globalThis, { feedbackWorld: world });

const standIns: Record<string, string> = {
  "server-only": "",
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

const { sendFeedback } = await import("../../app/actions/feedback.ts");

function form(message: string, shown?: string) {
  const data = new FormData();
  data.set("message", message);
  if (shown !== undefined) data.set("shownAccount", shown);
  return data;
}

test("a note is saved only when the session matches the account the page showed", async () => {
  world.saved.length = 0;
  world.session = () => ({ data: { user: { id: "me" } }, error: null });
  const sent = await sendFeedback({ status: "idle" }, form("The robotics board is missing a city filter.", "me"));
  assert.deepEqual(sent, { status: "sent" });
  assert.deepEqual(world.saved, [{ message: "The robotics board is missing a city filter.", source: "web", userId: "me" }]);

  for (const session of [
    () => ({ data: { user: null }, error: null }),
    () => ({ data: { user: null }, error: { message: "unreachable" } }),
    () => ({ data: { user: { id: "someone-else" } }, error: null }),
  ]) {
    world.saved.length = 0;
    world.session = session;
    const result = await sendFeedback({ status: "idle" }, form("Still the same note.", "me"));
    assert.equal(result.status, "error");
    assert.equal(world.saved.length, 0);
    if (result.status === "error") assert.match(result.error, /account on this page/);
  }
});

test("a page that showed nobody still saves a signed-out note, and keeps it when the session cannot be read", async () => {
  world.saved.length = 0;
  world.session = () => ({ data: { user: null }, error: null });
  const sent = await sendFeedback({ status: "idle" }, form("No account on this page.", ""));
  assert.equal(sent.status, "sent");
  assert.equal(world.saved[0].userId, null);

  world.saved.length = 0;
  world.session = () => ({ data: { user: null }, error: { message: "unreachable" } });
  const held = await sendFeedback({ status: "idle" }, form("No account on this page.", ""));
  assert.equal(held.status, "error");
  assert.equal(world.saved.length, 0);
});

test("a note the box counts as 2,000 is saved after line-break pairs become one", async () => {
  world.saved.length = 0;
  world.session = () => ({ data: { user: { id: "me" } }, error: null });
  const within = "a".repeat(100) + "\r\n".repeat(20) + "b".repeat(maxFeedbackLength - 120);
  const sent = await sendFeedback({ status: "idle" }, form(within, "me"));
  assert.equal(sent.status, "sent");
  assert.equal(world.saved[0].message.length, maxFeedbackLength);

  world.saved.length = 0;
  const over = "a".repeat(100) + "\r\n".repeat(21) + "b".repeat(maxFeedbackLength - 120);
  const refused = await sendFeedback({ status: "idle" }, form(over, "me"));
  assert.equal(refused.status, "error");
  assert.equal(world.saved.length, 0);
});
