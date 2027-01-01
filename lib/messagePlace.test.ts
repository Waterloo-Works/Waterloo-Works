import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement } from "react";
import { load, loaded } from "./loadTsx.ts";

// Source: at laptop widths a message lay over the job page's save and copy buttons, so the mark just pressed was hidden.
test("a message leaves the top of the page once no top bar is there to hold it", async t => {
  // Node has no window to measure, so this stands in for one of a given width.
  const watching = new Set<() => void>();
  const window = {
    innerWidth: 0,
    HTMLIFrameElement: class {},
    matchMedia: (query: string) => ({
      matches: window.innerWidth <= Number(query.match(/max-width: (\d+)px/)![1]),
      addEventListener: (_: string, changed: () => void) => watching.add(changed),
      removeEventListener: (_: string, changed: () => void) => watching.delete(changed),
    }),
  };
  const document = { addEventListener() {} };
  Object.assign(globalThis, { document, window: Object.assign(window, { document }), IS_REACT_ACT_ENVIRONMENT: true });
  let place = "";
  loaded.sonner = { Toaster: ({ position }: { position: string }) => { place = position; return null; } };
  t.after(() => {
    delete loaded.sonner;
    for (const name of ["document", "window", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, name);
  });
  const page = { nodeType: 1, tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: document, addEventListener() {} };
  const root = load("react-dom/client").createRoot(page);
  const { Toaster } = load("@/components/ui/sonner");

  window.innerWidth = 1440;
  await act(async () => root.render(createElement(Toaster)));
  assert.equal(place, "bottom-right");
  for (const [width, expected] of [[1024, "bottom-right"], [1023, "top-right"], [360, "top-right"], [1280, "bottom-right"]] as const) {
    window.innerWidth = width;
    await act(async () => watching.forEach(changed => changed()));
    assert.equal(place, expected, `${width} px`);
  }
  await act(async () => root.unmount());
});
