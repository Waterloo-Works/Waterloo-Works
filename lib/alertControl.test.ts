import { strict as assert } from "node:assert";
import test, { type TestContext } from "node:test";
import { act, createElement as el, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { load, loaded } from "./loadTsx.ts";

// The alerts action reads the visitor's cookies and opens the database. These answer for both.
let account: string | undefined, saved: Record<string, boolean> = {};
type Find = { where: { userId_region: { userId: string } } };
loaded["@/utils/supabase/server"] = { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: account ? { id: account } : null } }) } }) };
loaded["@/utils/prisma"] = { prisma: { jobAlert: {
  findMany: async ({ where }: { where: { userId: string } }) => [{ region: "ALL", active: saved[where.userId] }],
  findUnique: async ({ where: { userId_region: { userId } } }: Find) => ({ id: userId, active: saved[userId] }),
  update: async ({ where, data }: { where: { id: string }; data: { active: boolean } }) => ({ active: saved[where.id] = data.active }),
  upsert: async ({ where, update }: { where: { userId_region: { userId: string } }; update: { active: boolean } }) => {
    saved[where.userId_region.userId] = update.active;
  },
} } };

function inShell(signedIn: boolean, view: ReactElement) {
  const { AppRouterContext } = load("next/dist/shared/lib/app-router-context.shared-runtime");
  const { QueryClient, QueryClientProvider } = load("@tanstack/react-query");
  const { SignedInProvider } = load("@/components/SignedIn");
  return el(AppRouterContext.Provider, { value: { refresh: () => {} } }, el(QueryClientProvider, { client: new QueryClient() },
    el(SignedInProvider, { signedIn }, view)));
}
const drawnByServer = (signedIn: boolean, initialActive: boolean) =>
  renderToString(inShell(signedIn, el(load("@/components/CreateAlertButton").default, { region: "ALL", initialActive })));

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

function openLabs(t: TestContext) {
  const document = {
    createElement: (name: string) => new PageNode(name),
    createTextNode: (words: string) => Object.assign(new PageNode("text"), { words }),
    addEventListener() {},
  };
  Object.assign(globalThis, { document, window: { document, HTMLIFrameElement: class {} }, IS_REACT_ACT_ENVIRONMENT: true });
  let onPress = async () => {};
  // Once drawn, the real switch, link and tour settings watch the page, which PageNode cannot answer. Node cannot load the icons.
  const standIns = {
    glisse: { Switch: ({ checked, onCheckedChange }: { checked: boolean; onCheckedChange: () => Promise<void> }) => {
      onPress = onCheckedChange;
      return el("b", null, checked ? ", switch on" : ", switch off");
    } },
    "next/link": { __esModule: true, default: "a" },
    "posthog-js": { __esModule: true, default: { capture() {} } },
    "@/app/(shell)/labs/TourSettings": { TourSettings: () => null },
    "lucide-react": { ArrowRight: () => null, Bell: () => null, Rows3: () => null },
  };
  const again = ["@/components/CreateAlertButton", "@/app/(shell)/labs/page"];
  for (const name of again) delete loaded[name];
  Object.assign(loaded, standIns);
  t.after(() => {
    for (const name of [...again, ...Object.keys(standIns)]) delete loaded[name];
    for (const name of ["document", "window", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, name);
  });
  const place = new PageNode("div"), root = load("react-dom/client").createRoot(place);
  const shown = async (change: () => void | Promise<void>) => {
    await act(async () => change());
    return place.textContent.match(/(On|Off), switch (on|off)|Sign in/)?.[0];
  };
  return {
    fetched: async (who?: string) => { account = who; return inShell(!!who, await load("@/app/(shell)/labs/page").default()); },
    draw: (page: ReactElement) => shown(() => root.render(page)),
    press: () => shown(() => onPress()),
  };
}

// Source: someone who signed in or changed account in another tab came back to Labs and saw the wrong state.
// Next refreshes the open page then, which draws it again with the answer for the new account.
test("the open page's switch follows the account now signed in", async t => {
  const { fetched, draw } = openLabs(t);
  saved = { ada: true, ben: false };
  assert.equal(await draw(await fetched()), "Sign in");
  assert.equal(await draw(await fetched("ada")), "On, switch on");
  assert.equal(await draw(await fetched("ben")), "Off, switch off");
  assert.equal(await draw(await fetched("ada")), "On, switch on");
});

// Next can cancel the refresh after a save and draw data from before it: Back reuses the page it had, and a link it
// warmed uses the copy fetched then. Neither is a new answer, though the next account's can hold the same value.
test("a saved press stays on the switch when the page is drawn from older data", async t => {
  const { fetched, draw, press } = openLabs(t);
  saved = { ada: true, ben: true };
  const page = await fetched("ada"), warmed = await fetched("ada");
  assert.equal(await draw(page), "On, switch on");
  assert.equal(await press(), "Off, switch off");
  assert.equal(await draw(page), "Off, switch off");
  assert.equal(await draw(warmed), "Off, switch off");
  assert.equal(await draw(await fetched("ben")), "On, switch on");
});
