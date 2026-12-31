import { strict as assert } from "node:assert";
import test from "node:test";
import { createElement as el } from "react";
import { renderToString } from "react-dom/server";
import { load, loaded } from "./loadTsx.ts";

// The switch saves through this action, which opens the database. Drawing the control never calls it.
loaded["@/app/actions/alerts"] = {};

function control(signedIn: boolean, initialActive: boolean) {
  const { AppRouterContext } = load("next/dist/shared/lib/app-router-context.shared-runtime");
  const { QueryClient, QueryClientProvider } = load("@tanstack/react-query");
  const { SignedInProvider } = load("@/components/SignedIn");
  const { default: AlertControl } = load("@/components/CreateAlertButton");
  return el(AppRouterContext.Provider, { value: {} }, el(QueryClientProvider, { client: new QueryClient() },
    el(SignedInProvider, { signedIn }, el(AlertControl, { region: "ALL", initialActive }))));
}
const drawnByServer = (signedIn: boolean, initialActive: boolean) => renderToString(control(signedIn, initialActive));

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

// Source: someone who signed in or changed account in another tab came back to Labs and saw the wrong state.
// Next refreshes the open page then, which draws the same control again with the answer for the new account.
test("the open page's switch follows the account now signed in", t => {
  const document = { createElement: (name: string) => new PageNode(name), addEventListener() {} };
  Object.assign(globalThis, { document, window: { document, HTMLIFrameElement: class {} } });
  // Once drawn, the real switch and link measure and watch the page, which PageNode cannot answer.
  loaded.glisse = { Switch: ({ checked }: { checked: boolean }) => el("b", null, checked ? ", switch on" : ", switch off") };
  loaded["next/link"] = { __esModule: true, default: "a" };
  delete loaded["@/components/CreateAlertButton"];
  t.after(() => {
    for (const name of ["glisse", "next/link", "@/components/CreateAlertButton"]) delete loaded[name];
    for (const name of ["document", "window"]) Reflect.deleteProperty(globalThis, name);
  });
  const { flushSync } = load("react-dom"), place = new PageNode("div");
  const root = load("react-dom/client").createRoot(place);
  const refreshed = (signedIn: boolean, saved: boolean) => {
    flushSync(() => root.render(control(signedIn, saved)));
    return place.textContent;
  };

  assert.equal(refreshed(false, false), "Sign in");
  assert.equal(refreshed(true, true), "On, switch on");
  assert.equal(refreshed(true, false), "Off, switch off");
  assert.equal(refreshed(true, true), "On, switch on");
});
