import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Node strips types but cannot run JSX, so TypeScript compiles the page first.
function loadPage(name: string): ComponentType {
  const source = readFileSync(new URL(`../app/${name}/page.tsx`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS },
  });
  const page = {} as { default: ComponentType };
  new Function("require", "exports", outputText)(createRequire(import.meta.url), page);
  return page.default;
}

// Source: both texts promise to update this date when they change, but it used to show the day of the visit.
for (const name of ["privacy", "terms"]) {
  test(`the ${name} page's update date does not follow the clock`, (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2031, 2, 4) });
    const html = renderToStaticMarkup(createElement(loadPage(name)));
    assert.match(html, /Last updated: [A-Z][a-z]+ \d{1,2}, \d{4}</);
    assert.doesNotMatch(html, /Last updated: [^<]*2031/);
  });
}
