// Intent: pressing a button that clears a search or saves a directory card leaves the keyboard focus in a sensible place, and
// a screen reader is told something new each time.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { act, createElement as el, startTransition, useEffect, useMemo, useState, type ReactElement } from "react";
import { load, loaded } from "./loadTsx.ts";
import { PageNode } from "./testPage.ts";

const page: { activeElement?: Box; body?: Box } = {};
let heard = "";

// A page that also knows where the focus is. Like Chrome, it drops the focus to the body when the button that has it is
// disabled or leaves.
class Box extends PageNode {
  declare children: Box[];
  declare parentElement: Box | null;
  removeEventListener() {}
  setAttribute(name: string, value: string) { super.setAttribute(name, String(value)); if (name === "disabled") this.drop(); }
  appendChild(child: Box) { this.insertBefore(child, null); return child; }
  insertBefore(child: Box, next: Box | null) {
    child.parentElement?.children.splice(child.parentElement.children.indexOf(child), 1);
    this.children.splice(next ? this.children.indexOf(next) : this.children.length, 0, child);
    child.parentElement = this;
  }
  removeChild(child: Box) { super.removeChild(child); child.parentElement = null; child.drop(); }
  remove() { this.parentElement?.removeChild(this); }
  set nodeValue(words: string) { this.words = words; }
  contains(other?: Box | null): boolean { return !!other && (other === this || this.contains(other.parentElement)); }
  drop() { if (this.contains(page.activeElement)) page.activeElement = page.body; }
  focus() { page.activeElement = this; heard = this.textContent; }
  get isConnected(): boolean { return page.body!.contains(this); }
  get all(): Box[] { return [this, ...this.children.flatMap(child => child.all)]; }
  querySelector(tag: string) { return this.all.find(box => box.tagName === tag) ?? null; }
}

const blank = new Proxy({}, { get: (_, name) => name === "__esModule" ? true : () => null });
const pass = ({ children }: { children?: unknown }) => children;

// Next hands a page its new address in a transition, so it arrives a moment after the state the page set itself.
const readers = new Set<(search: string) => void>();
function useSearchParams() {
  const [search, read] = useState(() => window.location.search);
  useEffect(() => { readers.add(read); return () => { readers.delete(read); }; }, []);
  return useMemo(() => new URLSearchParams(search), [search]);
}

async function open(t: TestContext, path: string, view: () => ReactElement) {
  const document = Object.assign(page, {
    createElement: (name: string) => new Box(name),
    createTextNode: (words: string) => Object.assign(new Box("text"), { words }),
    addEventListener() {}, removeEventListener() {},
  });
  const location = new URL(path, "https://example.com");
  const window = {
    document, location, HTMLIFrameElement: class {}, addEventListener() {}, removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    history: { state: null, replaceState: (_: unknown, __: string, next: string) => {
      startTransition(() => readers.forEach(read => read(new URL(next, location).search)));
      location.href = String(new URL(next, location));
    } },
  };
  // The list asks for a frame to scroll the open job into view, which has nothing to do with the focus.
  Object.assign(globalThis, { document, window, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, IS_REACT_ACT_ENVIRONMENT: true });
  Object.assign(document, { head: new Box("head"), body: page.activeElement = new Box("body") });
  const place = page.body!.appendChild(new Box("div"));
  const root = load("react-dom/client").createRoot(place);
  t.after(async () => {
    await act(async () => root.unmount());
    for (const name of ["document", "window", "requestAnimationFrame", "cancelAnimationFrame", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, name);
  });
  const draw = () => root.render(view());
  await act(async () => draw());
  const button = (name: string) => place.all.find(box => box.tagName === "button" && (box.attributes["aria-label"] ?? box.textContent).split(":")[0] === name)!;
  // React keeps what it drew an element with beside it, which is the only way to a handler without a browser's events.
  const drawn = (box: Box) => (box as any)[Object.keys(box).find(key => key.startsWith("__reactProps$")) ?? ""];
  return {
    draw, button,
    press(name: string) {
      const box = button(name);
      box.focus();
      if (drawn(box).disabled) return;
      if (drawn(box).onClick) return drawn(box).onClick({});
      let form = box.parentElement!;
      while (form.tagName !== "form") form = form.parentElement!;
      // Node's FormData takes no form.
      drawn(form).onSubmit({ preventDefault() {}, currentTarget: undefined });
    },
    focus: () => {
      const { tagName, attributes, textContent } = page.activeElement!;
      return tagName === "body" ? "nothing" : attributes["aria-label"] ?? textContent;
    },
    status: () => place.all.findLast(box => box.attributes.role === "status" || box.attributes["aria-live"])!.textContent,
    /** Presses Enter on a control as a keyboard does, and says whether the page let it through. */
    enter(name: string, repeat: boolean) {
      let stopped = false;
      for (let box: Box | null = button(name); box; box = box.parentElement)
        (drawn(box) ?? {}).onKeyDown?.({ key: "Enter", repeat, preventDefault: () => { stopped = true; } });
      return !stopped;
    },
  };
}

Object.assign(loaded, {
  "next/navigation": { useSearchParams, useRouter: () => ({ refresh: () => startTransition(() => refreshed()) }) },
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

// Both jobs are at one company, so a search that matches both has the same totals as no search.
test("clearing the Labs board moves to its results and names them", async t => {
  const board = () => el(load("@/app/labs/board/BoardList").BoardList, { jobs, saved: new Set() });
  for (const [path, name, before] of [
    ["/labs/board?q=loom", "Clear filters", "2 openings"],
    ["/labs/board?q=kite", "Clear filters", "1 opening"],
    ["/labs/board?q=zzzz", "Clear filters", "0 openings"],
    ["/labs/board?q=zzzz", "Show all openings", "0 openings"],
  ]) {
    await t.test(`${name} at ${path}`, async t => {
      const { press, focus, status } = await open(t, path, board);
      assert.deepEqual([focus(), status()], ["nothing", before]);
      await act(async () => press(name));
      assert.deepEqual([focus(), status()], ["Job results", "Showing all openings, 2 openings"]);
    });
  }
});

test("clearing Jobs moves to its results, or to the heading when it has none, and names them", async t => {
  const archived = [{ ...jobs[0], id: "old", label: "Archived Dec 19, 2026" }];
  const search = () => el(load("@/components/job-search/JobSearchClient").default, { jobs, teams: [], archived });
  const one = "1 role · 1 company", two = "2 roles · 1 company", none = "0 roles · 0 companies";
  for (const [path, name, before, place, after] of [
    ["/job-search?loc=toronto", "Clear filters", one, "Job results", `Showing all jobs, ${two}`],
    ["/job-search?q=kite&loc=toronto&focus=all", "Clear search", none, "Job results", `Showing jobs with filters, ${one}`],
    ["/job-search?q=kite&loc=toronto&focus=all", "Without the location", none, "Job results", `Showing jobs matching kite, ${one}`],
    ["/job-search?shortlist=job-0", "Show all jobs", one, "Job results", `Showing all jobs, ${two}`],
    ["/job-search?shortlist=job-1,job-0", "Show all jobs", two, "Job results", `Showing all jobs, ${two}`],
    ["/job-search", "Clear filters", two, "Job results", `Showing all jobs, ${two}`],
    ["/job-search?q=zzzz&loc=toronto&focus=all", "Clear filters", none, "Job results", `Showing jobs matching zzzz, ${none}`],
    ["/job-search?shortlist=job-0&type=FULL_TIME", "Clear filters", one, "Job results", `Showing jobs in the shortlist, ${one}`],
    ["/job-search?tab=saved&type=FULL_TIME", "Clear filters", one, "Saved jobs", `Showing all saved jobs, ${one}`],
  ]) {
    await t.test(`${name} at ${path}`, async t => {
      const { press, focus, status } = await open(t, path, search);
      assert.deepEqual([focus(), status()], ["nothing", before]);
      await act(async () => press(name));
      assert.deepEqual([focus(), status()], [place, after]);
    });
  }

  await t.test("two clears in a row are told apart", async t => {
    const { press, status } = await open(t, "/job-search?shortlist=job-0,job-1&type=FULL_TIME", search);
    await act(async () => press("Clear filters"));
    assert.equal(status(), `Showing jobs in the shortlist, ${two}`);
    await act(async () => press("Show all jobs"));
    assert.equal(status(), `Showing all jobs, ${two}`);
  });
});

test("a directory card keeps the focus while it saves, and Hide card gives it to the answer", async t => {
  let listed = false;
  const member = () => ({ campus: "ada@uwaterloo.ca", other: "ada@example.com", campusVerifiedAt: new Date(0), otherVerifiedAt: new Date(0), name: "Ada Example", listed });
  const { press, button, enter, focus, status, draw } = await open(t, "/directory", () => el(load("@/app/(shell)/directory/MemberSettings").MemberSettings, { member: member() }));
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
  assert.equal(heard, "Your card is hidden.", "the answer is there when the focus arrives");
  assert.equal(button("Hide card"), undefined);
  assert.equal(saves, 4, "a second press while it saves sends nothing");
  assert.deepEqual([false, true, false].map(repeat => enter("Publish my card", repeat)), [true, false, true], "a held Enter presses once");
});
