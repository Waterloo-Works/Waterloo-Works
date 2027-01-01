import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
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

const standIn = (t: TestContext) => {
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  const { placeClearOf } = load<typeof import("./messagePlace")>("@/lib/messagePlace");
  return (innerWidth: number, innerHeight: number, right: number, bottom: number, inDetails?: boolean) => {
    Object.assign(globalThis, { window: { innerWidth, innerHeight } });
    return placeClearOf({ getBoundingClientRect: () => ({ right, top: bottom - 36, bottom }) } as Element, inDetails);
  };
};

// Source: on the Labs job board and Explore a message lay over the save mark just pressed. Boxes are as drawn on those pages.
test("a message moves to the other end of the page only for a control it would cover", t => {
  const place = standIn(t);
  for (const [width, height, right, bottom, expected, control] of [
    [1440, 900, 1360, 839, "top-right", "the board's lowest row"],
    [1440, 900, 1360, 756, undefined, "the board's row above it"],
    [1440, 900, 1360, 66, undefined, "a board row at the top"],
    [1440, 900, 1387, 860, "top-right", "Explore's right card"],
    [1440, 900, 994, 860, undefined, "Explore's middle card"],
    [1440, 900, 629, 896, undefined, "the Jobs page's lowest row"],
    [1024, 768, 984, 756, "top-right", "the board's lowest row"],
    [1024, 768, 984, 590, undefined, "a board row in the middle"],
    [1024, 768, 984, 66, undefined, "a board row at the top"],
    [1023, 768, 983, 756, undefined, "the board's lowest row on a page with a top bar"],
    [1023, 768, 983, 66, "bottom-right", "a board row at the top"],
    [768, 900, 728, 66, "bottom-right", "a board row at the top"],
    [768, 900, 728, 166, undefined, "a board row below three messages"],
    [768, 900, 728, 355, undefined, "the board's first row"],
    [768, 900, 262, 90, undefined, "a Jobs page row beside the message"],
    [700, 800, 660, 128, "bottom-right", "a board row three messages would reach"],
    [601, 800, 181, 66, undefined, "a control beside the message"],
    [600, 800, 180, 66, "bottom-right", "the same control under a message across the page"],
    [360, 800, 340, 66, "bottom-right", "a board row at the top of a phone"],
    [360, 800, 340, 20, "bottom-right", "a board row partly above the screen"],
    [360, 800, 344, 790, undefined, "the board's lowest row on a phone"],
  ] as const) assert.equal(place(width, height, right, bottom), expected, `${control}, ${width} px`);

  for (const [width, right, bottom, expected, control] of [
    [1440, 1331, 235, undefined, "a save mark"],
    [768, 684, 150, undefined, "a save mark"],
    [768, 684, 141, "bottom-right", "a save mark scrolled up"],
    [767, 687, 130, undefined, "a save mark"],
    [700, 620, 130, undefined, "a save mark"],
    [700, 620, 125, "bottom-right", "a save mark scrolled up"],
    [360, 280, 130, undefined, "a save mark"],
  ] as const) assert.equal(place(width, 900, right, bottom, true), expected, `${control} on a job page, ${width} px`);
});

// Source: a quick save, remove and save at 700 px left three messages over the icon of a board row's mark 92 px down.
test("three messages at the top end above every mark on a narrow list that keeps them there", t => {
  const place = standIn(t);
  for (const width of [320, 360, 600, 601, 700, 767, 768, 1023]) {
    // As Sonner 1.7.4 draws them, with one line of words or two: each message behind the front one lies 14 px lower and is 5% smaller.
    const [oneLine, twoLines] = [53.5, 73].map(height => (width <= 600 ? 16 : 32) + height / 2 + 2 * 14 + 0.9 * height / 2);
    for (let top = 0; top < 200; top++) {
      if (!place(width, 900, width - 40, top + 36)) assert(top > oneLine && top > twoLines, `a mark ${top} px down, ${width} px`);
    }
    assert.equal(place(width, 900, width - 40, 236), undefined, `a mark 200 px down, ${width} px`);
  }
});
