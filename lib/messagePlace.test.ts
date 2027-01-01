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
  let place = "", top: number | undefined;
  loaded.sonner = { Toaster: ({ position, offset }: { position: string; offset?: { top: number } }) => { place = position; top = offset?.top; return null; } };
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
  // A message moved to the top of a wide page starts below the Labs job board's 64px bar. A bar on a narrow page holds it instead.
  for (const [width, expected, from] of [[1024, "bottom-right", 80], [1023, "top-right", undefined], [360, "top-right", undefined], [1280, "bottom-right", 80]] as const) {
    window.innerWidth = width;
    await act(async () => watching.forEach(changed => changed()));
    assert.deepEqual([place, top], [expected, from], `${width} px`);
  }
  await act(async () => root.unmount());
});

// Source: on the Labs job board and Explore a message lay over the save mark just pressed. Boxes are as drawn on those pages.
test("a message moves to the top only for a control in the corner it would cover", t => {
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  const { placeClearOf } = load<typeof import("./messagePlace")>("@/lib/messagePlace");
  const place = (innerWidth: number, innerHeight: number, right: number, bottom: number) => {
    Object.assign(globalThis, { window: { innerWidth, innerHeight } });
    return placeClearOf({ getBoundingClientRect: () => ({ right, bottom }) } as Element);
  };
  for (const [width, height, right, bottom, expected, control] of [
    [1440, 900, 1360, 839, "top-right", "the board's lowest row"],
    [1440, 900, 1360, 756, undefined, "the board's row above it"],
    [1440, 900, 1387, 860, "top-right", "Explore's right card"],
    [1440, 900, 994, 860, undefined, "Explore's middle card"],
    [1440, 900, 629, 896, undefined, "the Jobs page's lowest row"],
    [1440, 900, 1331, 235, undefined, "a job page's save mark"],
    [1024, 768, 984, 756, "top-right", "the board's lowest row"],
    [1024, 768, 984, 590, undefined, "a board row in the middle"],
    [1023, 768, 983, 756, undefined, "the board's lowest row on a page with a top bar"],
    [360, 800, 344, 790, undefined, "the board's lowest row on a phone"],
  ] as const) assert.equal(place(width, height, right, bottom), expected, `${control}, ${width} px`);
});
