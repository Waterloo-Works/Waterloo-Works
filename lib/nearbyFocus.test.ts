// Intent: after Dismiss or Archive, keyboard focus lands on the closest row left, or the page heading after the last one.
import assert from "node:assert/strict";
import { test } from "node:test";
import { focusStep, ignoreHeldEnter, nearbyFocusTargets, restoreLostFocus } from "./nearbyFocus.ts";

const body = { name: "body" };

function row(name: string, connected = true) {
  return { name, isConnected: connected };
}

test("a middle row lands on the row below, then the row above, then the page heading", () => {
  const items = ["Admin Dashboard", "Robotics", "Front Desk", "Test Floor"];
  assert.deepEqual(nearbyFocusTargets(items, 2), ["Test Floor", "Robotics", "Admin Dashboard"]);
});

test("the bottom row of three lands on the closest row above, then the one above that, then the page heading", () => {
  const items = ["Admin Dashboard", "Robotics", "Front Desk", "Test Floor"];
  assert.deepEqual(nearbyFocusTargets(items, 3), ["Front Desk", "Robotics", "Admin Dashboard"]);
});

test("the last row lands on the page heading", () => {
  assert.deepEqual(nearbyFocusTargets(["Admin Dashboard", "Robotics"], 1), ["Admin Dashboard"]);
});

test("focus moves only from the document, and skips a row that has already left", () => {
  const gone = row("Front Desk", false);
  const next = row("Test Floor");
  const landed: string[] = [];
  restoreLostFocus([gone, next], body, body, target => landed.push(target.name));
  assert.deepEqual(landed, ["Test Floor"]);

  landed.length = 0;
  restoreLostFocus([next], { name: "Dismiss" }, body, target => landed.push(target.name));
  assert.deepEqual(landed, []);
});

test("a step takes the focus from the page or its own part, and leaves it with someone who has gone on", t => {
  const own = { name: "Send code" }, elsewhere = { name: "Search" };
  const area = { contains: (item: unknown) => item === own };
  t.after(() => Reflect.deleteProperty(globalThis, "document"));
  const landed = [body, own, elsewhere].map(activeElement => {
    Object.assign(globalThis, { document: { activeElement, body } });
    let focused = false;
    focusStep(area as unknown as HTMLElement, { focus: () => { focused = true; } } as unknown as HTMLElement);
    return focused;
  });
  assert.deepEqual(landed, [true, true, false]);
});

test("only Enter is ignored while held, so a held Backspace still clears a box", () => {
  const stopped = [["Enter", false], ["Enter", true], ["Backspace", true], ["a", true]].map(([key, repeat]) => {
    let prevented = false;
    ignoreHeldEnter({ key: key as string, repeat: repeat as boolean, preventDefault: () => { prevented = true; } });
    return prevented;
  });
  assert.deepEqual(stopped, [false, true, false, false]);
});
