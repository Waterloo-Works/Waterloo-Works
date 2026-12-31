import { strict as assert } from "node:assert";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { createElement as el } from "react";
import { renderToString } from "react-dom/server";
import ts from "typescript";

const nodeRequire = createRequire(import.meta.url);
// The switch saves through this action, which opens the database. Drawing the control never calls it.
const loaded: Record<string, object> = { "@/app/actions/alerts": {} };

// Node cannot run JSX or resolve "@/", so TypeScript compiles the site's own files first. Packages load
// the same way for the test and the site's files, because a second copy of one has its own React contexts.
function load(name: string) {
  if (!name.startsWith("@/")) return nodeRequire(name);
  if (loaded[name]) return loaded[name];
  const file = [".ts", ".tsx"].map(end => new URL(`../${name.slice(2)}${end}`, import.meta.url)).find(url => existsSync(url))!;
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  new Function("require", "exports", outputText)(load, loaded[name] = {});
  return loaded[name];
}

function drawnByServer(signedIn: boolean, initialActive: boolean) {
  const { AppRouterContext } = load("next/dist/shared/lib/app-router-context.shared-runtime");
  const { QueryClient, QueryClientProvider } = load("@tanstack/react-query");
  const { SignedInProvider } = load("@/components/SignedIn");
  const { default: AlertControl } = load("@/components/CreateAlertButton");
  return renderToString(el(AppRouterContext.Provider, { value: {} }, el(QueryClientProvider, { client: new QueryClient() },
    el(SignedInProvider, { signedIn }, el(AlertControl, { region: "ALL", initialActive })))));
}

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
