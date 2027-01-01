// Intent: a screen reader hears a result even when it skips the status line, because whatever takes the focus is described by it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "./loadTsx.ts";

// Node cannot load the icons or run the server actions.
loaded["lucide-react"] = { Check: () => null };
loaded["next/navigation"] = { useRouter: () => ({}) };
loaded["@/app/actions/directory"] = {};

/** The role of each element that describes the control `tag` with this name. */
function describedBy(html: string, tag: string, name: string) {
  const control = html.match(new RegExp(`<${tag} [^>]*="${name}"[^>]*>`))![0];
  return control.match(/aria-describedby="([^"]+)"/)?.[1].split(" ").map(id => html.match(new RegExp(`<p id="${id}"(?: role="(\\w+)")?`))?.[1]);
}

test("the skills box is described by what was just added or removed, and by its error", () => {
  const { SkillsInput } = load("@/components/profile/SkillsInput");
  const box = (error?: string) => renderToStaticMarkup(createElement(SkillsInput, { skills: ["Go"], onChange() {}, name: "skills", maxLength: 99, error }));
  assert.deepEqual(describedBy(box(), "input", "skills"), ["status"]);
  assert.deepEqual(describedBy(box("Too long"), "input", "skills"), ["status", undefined]);
});

test("an unverified address and a verified one are both described by their own status line", () => {
  const { MemberSettings } = load("@/app/(shell)/directory/MemberSettings");
  const html = renderToStaticMarkup(createElement(MemberSettings, { member: { campus: "ada@example.com", other: null } }));
  assert.deepEqual(describedBy(html, "button", "Change Waterloo email"), ["status"]);
  assert.deepEqual(describedBy(html, "input", "Work or personal email"), ["status"]);
  const [change, address] = ["Change Waterloo email", "Work or personal email"].map(name => html.match(new RegExp(`="${name}" aria-describedby="([^"]+)"`))?.[1]);
  assert.notEqual(change, address);
});
