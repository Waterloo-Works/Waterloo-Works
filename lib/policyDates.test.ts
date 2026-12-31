import { strict as assert } from "node:assert";
import test from "node:test";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "./loadTsx.ts";

// Source: both texts promise to update this date when they change.
for (const name of ["privacy", "terms"]) {
  test(`the ${name} page's update date does not follow the clock`, (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2031, 2, 4) });
    const html = renderToStaticMarkup(createElement(load<{ default: ComponentType }>(`@/app/${name}/page`).default));
    assert.match(html, /Last updated: [A-Z][a-z]+ \d{1,2}, \d{4}</);
    assert.doesNotMatch(html, /Last updated: [^<]*2031/);
  });
}
