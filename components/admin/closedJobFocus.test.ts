// Intent: after Dismiss or Archive, keyboard focus lands on the closest row left, or the page heading after the last one.
import assert from "node:assert/strict";
import { test } from "node:test";
import { nearbyFocusTargets, restoreLostFocus } from "./closedJobFocus.ts";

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
