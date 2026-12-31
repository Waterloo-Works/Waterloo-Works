// Intent: after Dismiss or Archive, keyboard focus lands on the closest row left, or the page heading after the last one.
import assert from "node:assert/strict";
import { test } from "node:test";
import { closedJobFocusTargets, restoreClosedJobFocus } from "./closedJobFocus.ts";

const body = { name: "body" };
const heading = { name: "Admin Dashboard" };

function row(name: string, connected = true) {
  return { name, isConnected: connected };
}

test("a middle row lands on the row below, then the row above, then the page heading", () => {
  const links = ["Robotics", "Front Desk", "Test Floor"];
  assert.deepEqual(closedJobFocusTargets(links, 1, heading), ["Test Floor", "Robotics", heading]);
});

test("the bottom row lands on the row above, and the last row lands on the page heading", () => {
  assert.deepEqual(closedJobFocusTargets(["Robotics", "Front Desk"], 1, heading), ["Robotics", heading]);
  assert.deepEqual(closedJobFocusTargets(["Robotics"], 0, heading), [heading]);
});

test("focus moves only from the document, and skips a row that has already left", () => {
  const gone = row("Front Desk", false);
  const next = row("Test Floor");
  const landed: string[] = [];
  restoreClosedJobFocus([gone, next], body, body, target => landed.push(target.name));
  assert.deepEqual(landed, ["Test Floor"]);

  landed.length = 0;
  restoreClosedJobFocus([next], { name: "Dismiss" }, body, target => landed.push(target.name));
  assert.deepEqual(landed, []);
});
