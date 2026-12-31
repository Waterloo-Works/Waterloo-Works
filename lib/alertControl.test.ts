import { strict as assert } from "node:assert";
import test, { type TestContext } from "node:test";
import { act, createElement as el } from "react";
import { renderToString } from "react-dom/server";
import { load, loaded } from "./loadTsx.ts";

// The switch saves through this action, which opens the database. A press here always turns alerts on.
loaded["@/app/actions/alerts"] = { toggleRegionAlert: async () => ({ success: true, active: true }) };

function control(signedIn: boolean, saved: { active: boolean }) {
  const { AppRouterContext } = load("next/dist/shared/lib/app-router-context.shared-runtime");
  const { QueryClient, QueryClientProvider } = load("@tanstack/react-query");
  const { SignedInProvider } = load("@/components/SignedIn");
  const { default: AlertControl } = load("@/components/CreateAlertButton");
  return el(AppRouterContext.Provider, { value: { refresh() {} } }, el(QueryClientProvider, { client: new QueryClient() },
    el(SignedInProvider, { signedIn }, el(AlertControl, { region: "ALL", saved }))));
}
const drawnByServer = (signedIn: boolean, active: boolean) => renderToString(control(signedIn, { active }));

// Source: React error 418 on Labs. The server drew an empty space where the browser drew one of these.
test("the server draws the job alerts switch as it was saved", () => {
  for (const active of [true, false]) {
    const [button] = drawnByServer(true, active).match(/<button[^>]*role="switch"[^>]*>/) ?? [""];
    assert.match(button, new RegExp(`aria-checked="${active}"`));
  }
});

test("the server draws the sign-in link for a signed-out person", () => {
  const html = drawnByServer(false, false);
  assert.match(html, /<a [^>]*href="\/login\?next=\/labs"[^>]*>Sign in</);
  assert.doesNotMatch(html, /role="switch"/);
});

// Node has no page for React to draw on, so this stands in for one: it only keeps elements and their words.
class PageNode {
  nodeType = 1;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  ownerDocument: unknown = globalThis.document;
  style = {};
  children: PageNode[] = [];
  words = "";
  tagName: string;
  constructor(tagName: string) { this.tagName = tagName; }
  addEventListener() {}
  setAttribute() {}
  appendChild(child: PageNode) { this.children.push(child); }
  removeChild(child: PageNode) { this.children.splice(this.children.indexOf(child), 1); }
  get textContent(): string { return this.words + this.children.map(child => child.textContent).join(""); }
  set textContent(words) { this.words = words; this.children = []; }
}

/** The control on an open page. `draw` returns the words it shows after a redraw, `press` those after a press. */
function openPage(t: TestContext) {
  const document = { createElement: (name: string) => new PageNode(name), addEventListener() {} };
  Object.assign(globalThis, { document, window: { document, HTMLIFrameElement: class {} }, IS_REACT_ACT_ENVIRONMENT: true });
  let onPress = async () => {};
  // Once drawn, the real switch and link measure and watch the page, which PageNode cannot answer.
  loaded.glisse = { Switch: ({ checked, onCheckedChange }: { checked: boolean; onCheckedChange: () => Promise<void> }) => {
    onPress = onCheckedChange;
    return el("b", null, checked ? ", switch on" : ", switch off");
  } };
  loaded["next/link"] = { __esModule: true, default: "a" };
  loaded["posthog-js"] = { __esModule: true, default: { capture() {} } };
  delete loaded["@/components/CreateAlertButton"];
  t.after(() => {
    for (const name of ["glisse", "next/link", "posthog-js", "@/components/CreateAlertButton"]) delete loaded[name];
    for (const name of ["document", "window", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, name);
  });
  const place = new PageNode("div"), root = load("react-dom/client").createRoot(place);
  const shown = async (change: () => void | Promise<void>) => { await act(async () => change()); return place.textContent; };
  return {
    draw: (signedIn: boolean, saved: { active: boolean }) => shown(() => root.render(control(signedIn, saved))),
    press: () => shown(() => onPress()),
  };
}

// Source: someone who signed in or changed account in another tab came back to Labs and saw the wrong state.
// Next refreshes the open page then, which draws the same control again with the answer for the new account.
test("the open page's switch follows the account now signed in", async t => {
  const { draw } = openPage(t);
  assert.equal(await draw(false, { active: false }), "Sign in");
  assert.equal(await draw(true, { active: true }), "On, switch on");
  assert.equal(await draw(true, { active: false }), "Off, switch off");
  assert.equal(await draw(true, { active: true }), "On, switch on");
});

// Source: a code review finding. Going Back while the refresh after a save is on its way cancels it, and Next draws the
// page again from the answer it already had, which is older than the save.
test("a saved press stays on the switch until the server answers again", async t => {
  const { draw, press } = openPage(t), before = { active: false };
  assert.equal(await draw(true, before), "Off, switch off");
  assert.equal(await press(), "On, switch on");
  assert.equal(await draw(true, before), "On, switch on");
  assert.equal(await draw(true, { active: false }), "Off, switch off");
});
