// Intent: Waterloo's error pages never repeat text from a link, Reload page reloads, and a failed log out keeps the page.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "../loadTsx.ts";

const { redirect } = load<typeof import("next/navigation")>("next/navigation");
const { toast } = load<typeof import("sonner")>("sonner");

type SignInErrorPage = (props: { searchParams: Promise<{ error?: string | string[] }> }) => Promise<ReactElement>;
type Pressable = ReactElement<{ children?: ReactNode; onClick?: () => void }>;

const signInErrorPages = {
  "@/app/auth/auth-code-error/page": {
    no_code: "Sign-in stopped before it finished.",
    exchange_failed: "Your sign-in may have expired.",
    profile_creation_failed: "We couldn&#x27;t set up your account.",
  },
  "@/app/auth/error/page": {
    "Account setup failed": "We couldn&#x27;t set up your account.",
    "Email confirmation failed": "The link in your email may have expired.",
    "No token hash or type": "The link in your email is incomplete.",
  },
};

for (const [path, sentences] of Object.entries(signInErrorPages)) {
  const page = async (error?: string | string[]) =>
    renderToStaticMarkup(await load<{ default: SignInErrorPage }>(path).default({ searchParams: Promise.resolve({ error }) }));

  test(`${path} says why for each value the sign-in routes send, and links to sign-in`, async () => {
    for (const [value, sentence] of Object.entries(sentences)) {
      const html = await page(value);
      assert.ok(html.includes(`>${sentence}</p>`), `${value}: ${html}`);
      assert.match(html, /<a [^>]*href="\/login"/);
    }
  });

  test(`${path} looks the same whatever else its link says`, async () => {
    const plain = await page();
    assert.match(plain, />Try signing in again\.<\/p>/);
    for (const value of ["Your account is locked. Call 1-800-555-0199", "constructor", ["no_code", "Call us"]]) {
      assert.equal(await page(value), plain);
    }
  });
}

function findButton(node: ReactNode, label: string): Pressable | undefined {
  if (Array.isArray(node)) return node.map(child => findButton(child, label)).find(Boolean);
  if (!isValidElement<{ children?: ReactNode }>(node)) return undefined;
  if (node.type === "button" && node.props.children === label) return node;
  return findButton(node.props.children, label);
}

for (const path of ["@/app/error", "@/app/(shell)/error"]) {
  test(`${path}: Reload page loads the page again`, (t) => {
    const ErrorScreen = load<{ default: (props: { error: Error; reset: () => void }) => ReactElement }>(path).default;
    let screen: ReactNode;
    renderToStaticMarkup(load("react").createElement(() => screen = ErrorScreen({ error: new Error("Database is down"), reset() {} })));

    let reloads = 0;
    Object.assign(globalThis, { window: { location: { reload: () => { reloads += 1; } } } });
    t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
    findButton(screen, "Reload page")!.props.onClick!();
    assert.equal(reloads, 1);
  });
}

type LogOutForm = (props: { action: () => Promise<void>; children: ReactNode }) => ReactElement<{ action: () => Promise<void> }>;
const pressLogOut = (action: () => Promise<void>) =>
  load<{ LogOutForm: LogOutForm }>("@/components/LogOutForm").LogOutForm({ action, children: "Log out" }).props.action();
const messages = () => toast.getHistory().map(message => "title" in message && message.title);

test("a log out that works still hands its redirect to Next, with no message", async () => {
  await assert.rejects(pressLogOut(async () => redirect("/")), { message: "NEXT_REDIRECT" });
  assert.deepEqual(messages(), []);
});

test("a log out that fails says so and leaves the page alone", async () => {
  await pressLogOut(async () => { throw new TypeError("Failed to fetch"); });
  assert.deepEqual(messages(), ["Couldn't log out. Try again."]);
});
