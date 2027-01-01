// Intent: pressing a button that clears a search or saves a directory card leaves the keyboard focus in a sensible place.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { act, createElement as el, type ReactElement } from "react";
import { load, loaded } from "./loadTsx.ts";

const page: { activeElement?: Box; body?: Box } = {};

// Node has no page, so this stands in for one. Like Chrome, it drops the focus to the body when the button that has it
// is disabled or leaves.
class Box {
  nodeType = 1;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  ownerDocument = page;
  style = { setProperty() {} };
  attributes: Record<string, string> = {};
  children: Box[] = [];
  parentNode: Box | null = null;
  words = "";
  tagName: string;
  constructor(tagName: string) { this.tagName = tagName; }
  addEventListener() {}
  removeEventListener() {}
  setAttribute(name: string, value: string) { this.attributes[name] = String(value); if (name === "disabled") this.drop(); }
  removeAttribute(name: string) { delete this.attributes[name]; }
  appendChild(child: Box) { return this.insertBefore(child, null); }
  insertBefore(child: Box, next: Box | null) {
    child.parentNode?.children.splice(child.parentNode.children.indexOf(child), 1);
    this.children.splice(next ? this.children.indexOf(next) : this.children.length, 0, child);
    child.parentNode = this;
    return child;
  }
  removeChild(child: Box) { this.children.splice(this.children.indexOf(child), 1); child.parentNode = null; child.drop(); }
  remove() { this.parentNode?.removeChild(this); }
  contains(other?: Box | null): boolean { return !!other && (other === this || this.contains(other.parentNode)); }
  drop() { if (this.contains(page.activeElement)) page.activeElement = page.body; }
  focus() { page.activeElement = this; }
  get isConnected(): boolean { return page.body!.contains(this); }
  get all(): Box[] { return [this, ...this.children.flatMap(child => child.all)]; }
  querySelector(tag: string) { return this.all.find(box => box.tagName === tag) ?? null; }
  get textContent(): string { return this.words + this.children.map(child => child.textContent).join(""); }
  set textContent(words) { this.words = words; this.children = []; }
}

const blank = new Proxy({}, { get: (_, name) => name === "__esModule" ? true : () => null });
const pass = ({ children }: { children?: unknown }) => children;

async function open(t: TestContext, path: string, view: () => ReactElement) {
  const body = page.body = page.activeElement = new Box("body"), place = body.appendChild(new Box("div"));
  const document = Object.assign(page, {
    nodeType: 9, head: new Box("head"), createElement: (name: string) => new Box(name),
    createTextNode: (words: string) => Object.assign(new Box("text"), { nodeType: 3, words }), addEventListener() {}, removeEventListener() {},
  });
  const location = new URL(path, "https://example.com");
  const window = {
    document, location, HTMLIFrameElement: class {}, addEventListener() {}, removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    history: { state: null, replaceState: (_: unknown, __: string, next: string) => { location.href = String(new URL(next, location)); } },
  };
  // The list asks for a frame to scroll the open job into view, which has nothing to do with the focus.
  Object.assign(globalThis, { document, window, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, IS_REACT_ACT_ENVIRONMENT: true });
  const root = load("react-dom/client").createRoot(place);
  t.after(async () => {
    await act(async () => root.unmount());
    for (const name of ["document", "window", "requestAnimationFrame", "cancelAnimationFrame", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, name);
  });
  const draw = () => root.render(view());
  await act(async () => draw());
  const button = (name: string) => place.all.find(box => box.tagName === "button" && (box.attributes["aria-label"] ?? box.textContent).split(":")[0] === name)!;
  // React keeps what it drew an element with beside it, which is the only way to a handler without a browser's events.
  const drawn = (box: Box) => (box as any)[Object.keys(box).find(key => key.startsWith("__reactProps$"))!];
  return {
    draw, button,
    press(name: string) {
      const box = button(name);
      box.focus();
      if (drawn(box).disabled) return;
      if (drawn(box).onClick) return drawn(box).onClick({});
      let form = box.parentNode!;
      while (form.tagName !== "form") form = form.parentNode!;
      // Node's FormData takes no form.
      drawn(form).onSubmit({ preventDefault() {}, currentTarget: undefined });
    },
    focus: () => {
      const { tagName, attributes, textContent } = page.activeElement!;
      return tagName === "body" ? "nothing" : attributes["aria-label"] ?? textContent;
    },
    status: () => place.all.findLast(box => box.attributes.role === "status")!.textContent,
  };
}

Object.assign(loaded, {
  "next/navigation": { useSearchParams: () => new URL(window.location.href).searchParams, useRouter: () => ({ refresh: () => refreshed() }) },
  "next/link": { __esModule: true, default: ({ prefetch: _, ...props }: Record<string, unknown>) => el("a", props) },
  "posthog-js": { __esModule: true, default: { capture() {} } },
  "lucide-react": blank,
  glisse: { Button: "button", SearchField: () => null, Select: () => null, Sheet: () => null },
  "@/components/BookmarkButton": blank,
  "@/components/FaviconImage": blank,
  "@/components/CampusGoose": blank,
  "@/components/TourGate": blank,
  "@/components/ArchiveReadRetry": blank,
  "@/components/ArchivedSavedCard": blank,
  "@/components/job-search/JobDetail": blank,
  "@/components/ui/dropdown-menu": blank,
  "@/components/ui/resizable": { ResizableHandle: () => null, ResizablePanel: pass, ResizablePanelGroup: pass },
  "@/hooks/useBookmarks": { useBookmarkedIds: () => ({ data: { ids: ["old"] } }) },
  "@/app/actions/directory": { publishCard: () => answer(), hideCard: () => answer() },
});
let refreshed = () => {}, answer: () => Promise<{ ok: boolean; message: string }>;

const jobs = ["Loom Engineer", "Kite Engineer"].map((position, n) => ({
  id: `job-${n}`, position, company: "Maple Loom", location: n ? "Remote" : "Toronto, ON", employmentType: "FULL_TIME", createdAt: new Date(0), updatedAt: new Date(0),
  tags: [], notes: "", salaryMin: null, salaryMax: null, currency: null, period: null, equityMin: null, equityMax: null,
}));

test("clearing the Labs board moves to its results", async t => {
  const board = () => el(load("@/app/labs/board/BoardList").BoardList, { jobs, saved: new Set() });
  for (const [path, name] of [["/labs/board?q=loom", "Clear filters"], ["/labs/board?q=zzzz", "Clear filters"], ["/labs/board?q=zzzz", "Show all openings"]]) {
    await t.test(`${name} at ${path}`, async t => {
      const { press, focus } = await open(t, path, board);
      assert.equal(focus(), "nothing");
      await act(async () => press(name));
      assert.equal(focus(), "Job results");
    });
  }
});

test("clearing Jobs moves to its results, or to the heading when it has none", async t => {
  const archived = [{ ...jobs[0], id: "old", label: "Archived Dec 19, 2026" }];
  const search = () => el(load("@/components/job-search/JobSearchClient").default, { jobs, teams: [], archived });
  for (const [path, name, place] of [
    ["/job-search?loc=toronto", "Clear filters", "Job results"],
    ["/job-search?q=loom&loc=remote&focus=all", "Clear search", "Job results"],
    ["/job-search?q=loom&loc=remote&focus=all", "Without the location", "Job results"],
    ["/job-search?shortlist=job-0", "Show all jobs", "Job results"],
    ["/job-search?tab=saved&type=FULL_TIME", "Clear filters", "Saved jobs"],
  ]) {
    await t.test(`${name} at ${path}`, async t => {
      const { press, focus } = await open(t, path, search);
      assert.equal(focus(), "nothing");
      await act(async () => press(name));
      assert.equal(focus(), place);
    });
  }
});

test("a directory card keeps the focus while it saves, and Hide card gives it to the answer", async t => {
  let listed = false;
  const member = () => ({ campus: "ada@uwaterloo.ca", other: "ada@example.com", campusVerifiedAt: new Date(0), otherVerifiedAt: new Date(0), name: "Ada Example", listed });
  const { press, button, focus, status, draw } = await open(t, "/directory", () => el(load("@/app/(shell)/directory/MemberSettings").MemberSettings, { member: member() }));
  let saves = 0, finish = (_: { ok: boolean; message: string }) => {};
  answer = () => { saves++; return new Promise(resolve => { finish = resolve; }); };
  refreshed = draw;
  const save = async (name: string, message: string, ok = true) => {
    await act(async () => press(name));
    assert.deepEqual([focus(), status()], [name, ""], `${name} while it saves`);
    await act(async () => press(name));
    if (ok) listed = name !== "Hide card";
    await act(async () => finish({ ok, message }));
    assert.equal(status(), message);
  };

  await save("Publish my card", "Your directory card is public.");
  assert.equal(focus(), "Update public card");
  await save("Update public card", "Your directory card is public.");
  assert.equal(focus(), "Update public card");
  await save("Hide card", "Please try again.", false);
  assert.equal(focus(), "Hide card");
  await save("Hide card", "Your card is hidden.");
  assert.equal(focus(), "Your card is hidden.");
  assert.equal(button("Hide card"), undefined);
  assert.equal(saves, 4, "a second press while it saves sends nothing");
});
