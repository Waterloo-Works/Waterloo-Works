// Intent: a sign-in name made only of spaces, which a direct request to Supabase can store, shows the email address.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { accountLabel } from "./accountLabel.ts";
import { load, loaded } from "./loadTsx.ts";

const email = "rowan@example.com";
const label = (full_name?: unknown) => accountLabel({ email, user_metadata: { full_name } });

test("a blank or missing name falls back to the email address", () => {
  for (const name of ["   ", "\t\n", "", undefined, null]) assert.deepEqual(label(name), { name: email, initials: "R" });
  assert.deepEqual(accountLabel(null), { name: undefined, initials: "U" });
});

test("a name gives its first and last initials", () => {
  assert.deepEqual(label("ada example"), { name: "ada example", initials: "AE" });
  assert.deepEqual(label("  Ada  Beatrix Example "), { name: "Ada Beatrix Example", initials: "AE" });
  assert.deepEqual(label("Ada"), { name: "Ada", initials: "A" });
});

test("the account menu draws for a name made only of spaces", () => {
  loaded["@/app/actions/auth"] = {};
  loaded["next/link"] = { __esModule: true, default: "a" };
  const { SidebarProfileMenu } = load("@/components/SidebarProfileMenu");
  const html = renderToStaticMarkup(createElement(SidebarProfileMenu, { user: { email, user_metadata: { full_name: "   " } }, isAdmin: false }));
  assert.deepEqual(html.match(/(?<=>)[^<]+/g), ["R", email, email]);
});
