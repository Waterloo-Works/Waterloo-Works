// Intent: pressing a button that clears a search or saves a directory card leaves the keyboard focus in a sensible place, and
// a screen reader is told something new each time.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { act, createElement as el, Profiler, startTransition, useEffect, useMemo, useState, type ReactElement } from "react";
import { load, loaded } from "./loadTsx.ts";
import { PageNode } from "./testPage.ts";

const page: { activeElement?: Box; body?: Box } = {};
let heard = "", inView = "", told: (string | undefined)[] | undefined;

// A page that also knows where the focus is. Like Chrome, it drops the focus to the body when the button that has it is
// disabled or leaves.
class Box extends PageNode {
  declare children: Box[];
  declare parentElement: Box | null;
  removeEventListener() {}
  setAttribute(name: string, value: string) { super.setAttribute(name, String(value)); if (name === "disabled") this.drop(); }
  appendChild(child: Box) { child.leave(); super.appendChild(child); return child; }
  insertBefore(child: Box, next: Box) { child.leave(); super.insertBefore(child, next); }
  leave() { this.parentElement?.children.splice(this.parentElement.children.indexOf(this), 1); }
  removeChild(child: Box) { super.removeChild(child); child.parentElement = null; child.drop(); }
  remove() { this.parentElement?.removeChild(this); }
  set nodeValue(words: string) { this.words = words; }
  contains(other?: Box | null): boolean { return !!other && (other === this || this.contains(other.parentElement)); }
  drop() { if (this.contains(page.activeElement)) page.activeElement = page.body; }
  focus() { page.activeElement = this; heard = this.textContent; told = this.described; }
  scrollIntoView() { inView = this.textContent; }
  /** Its words as Chrome puts them in a name or a description on a page the server drew: without a piece that is only a space. */
  get given() { return this.all.map(box => box.words).filter(words => words.trim()).join(""); }
  /** The lines a screen reader reads together with this one, as it can skip a line that changes while the focus moves. */
  get described() { return this.attributes["aria-describedby"]?.split(" ").map(id => page.body!.all.find(box => box.attributes.id === id)?.given); }
  get isConnected(): boolean { return page.body!.contains(this); }
  get all(): Box[] { return [this, ...this.children.flatMap(child => child.all)]; }
  querySelector(tag: string) { return this.all.find(box => box.tagName === tag) ?? null; }
}

const blank = new Proxy({}, { get: (_, name) => name === "__esModule" ? true : () => null });
const pass = ({ children }: { children?: unknown }) => children;

// Next hands a page its new address in a transition, so it arrives a moment after the state the page set itself.
const readers = new Set<(search: string) => void>();
const deliver = () => startTransition(() => readers.forEach(read => read(window.location.search)));
/** How often nothing had the focus once a page had drawn, which a screen reader hears as leaving the page. */
let adrift = 0;
function useSearchParams() {
  const [search, read] = useState(() => window.location.search);
  useEffect(() => { readers.add(read); return () => { readers.delete(read); }; }, []);
  return useMemo(() => new URLSearchParams(search), [search]);
}

/** With `hold`, a new address reaches the page only when the test calls deliver(). */
async function open(t: TestContext, path: string, view: () => ReactElement, hold = false) {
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
      location.href = String(new URL(next, location));
      if (!hold) deliver();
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
  const line = (name: string, value: string) => place.all.findLast(box => box.attributes[name] === value)?.textContent;
  const status = () => line("role", "status"), lines: (string | undefined)[] = [];
  const sample = () => {
    if (status() !== lines.at(-1)) lines.push(status());
    if (page.activeElement === page.body) adrift++;
  };
  const draw = () => root.render(el(Profiler, { id: "page", onRender: sample }, view()));
  await act(async () => draw());
  const button = (name: string) => place.all.find(box => box.tagName === "button" && (box.attributes["aria-label"] ?? box.textContent).split(":")[0] === name)!;
  // React keeps what it drew an element with beside it, which is the only way to a handler without a browser's events.
  const drawn = (box: Box) => (box as any)[Object.keys(box).find(key => key.startsWith("__reactProps$")) ?? ""];
  return {
    draw, button, status,
    /** Each wording the status line has had, including one that lasts for a single drawing. */
    lines,
    described: () => page.activeElement!.described,
    /** The Labs board's line, which has no role. */
    live: () => line("aria-live", "polite"),
    press(name: string) {
      const box = button(name);
      box.focus();
      adrift = 0;
      if (drawn(box).disabled) return;
      if (drawn(box).onClick) return drawn(box).onClick({ currentTarget: box });
      let form = box.parentElement!;
      while (form.tagName !== "form") form = form.parentElement!;
      // Node's FormData takes no form.
      drawn(form).onSubmit({ preventDefault() {}, currentTarget: undefined });
    },
    focus: () => {
      const { tagName, attributes, textContent } = page.activeElement!;
      const title = page.body!.all.find(box => box.attributes.id && box.attributes.id === attributes["aria-labelledby"]);
      return tagName === "body" ? "nothing" : attributes["aria-label"] ?? (title ?? page.activeElement!).textContent;
    },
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
      const { press, focus, live, described } = await open(t, path, board);
      assert.deepEqual([focus(), live()], ["nothing", before]);
      await act(async () => press(name));
      const said = "Showing all openings, 2 openings";
      assert.deepEqual([focus(), live(), described()], ["Job results", said, [said]]);
      assert.deepEqual(told, [said], "the new line is there when the focus arrives");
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
    ["/job-search?q=enginer&focus=all", "engineer", none, "Job results", `Showing jobs matching engineer, ${two}`],
    ["/job-search?q=kite&loc=toronto&focus=all", "Without the location", none, "Job results", `Showing jobs matching kite, ${one}`],
    ["/job-search?shortlist=job-0", "Show all jobs", one, "Job results", `Showing all jobs, ${two}`],
    ["/job-search?shortlist=job-1,job-0", "Show all jobs", two, "Job results", `Showing all jobs, ${two}`],
    ["/job-search", "Clear filters", two, "Job results", `Showing all jobs, ${two}`],
    ["/job-search?q=zzzz&loc=toronto&focus=all", "Clear filters", none, "Job results", `Showing jobs matching zzzz, ${none}`],
    ["/job-search?shortlist=job-0&type=FULL_TIME", "Clear filters", one, "Job results", `Showing jobs in the shortlist, ${one}`],
    ["/job-search?tab=saved&type=FULL_TIME", "Clear filters", one, "Saved jobs", `Showing all saved jobs, ${one}`],
    ["/job-search?tab=saved", "All jobs", one, "Job results", `Showing all jobs, ${two}`],
    ["/job-search?tab=saved&loc=toronto", "All jobs", one, "Job results", `Showing jobs with filters, ${one}`],
    ["/job-search?tab=saved&q=zzzz", "All jobs", none, "Job results", `Showing jobs matching zzzz, ${none}`],
  ]) {
    await t.test(`${name} at ${path}`, async t => {
      const { press, focus, status, described } = await open(t, path, search);
      assert.deepEqual([focus(), status()], ["nothing", before]);
      await act(async () => press(name));
      assert.deepEqual([focus(), status(), described()], [place, after, after.endsWith(none) ? [after, "No matching jobs"] : [after]]);
      assert.deepEqual(told, described(), "the new line is there when the focus arrives");
      assert.equal(adrift, 0, "the focus is never on nothing in between");
    });
  }

  await t.test("a way out of an empty list is named with its count", async t => {
    const { button } = await open(t, "/job-search?q=kite&loc=toronto&focus=all", search);
    assert.equal(button("Without the location").given, "Without the location: 1 role");
  });

  const shortlist = `Showing jobs in the shortlist, ${two}`, all = `Showing all jobs, ${two}`;
  for (const [path, first, said] of [
    ["/job-search?shortlist=job-1,job-0", null, [two, all]],
    ["/job-search?shortlist=job-1,job-0&type=FULL_TIME", "Clear filters", [two, shortlist, all]],
  ] as const) {
    await t.test(`Show all jobs is read out once, with its list, ${first ? `after ${first}` : "when the address comes late"}`, async t => {
      const { press, focus, lines } = await open(t, path, search, true);
      if (first) {
        await act(async () => press(first));
        await act(async () => deliver());
      }
      await act(async () => press("Show all jobs"));
      assert.deepEqual([focus(), lines], ["Show all jobs", said.slice(0, -1)], "until the address is here");
      await act(async () => deliver());
      assert.deepEqual([focus(), lines], ["Job results", said]);
    });
  }

  await t.test("All jobs after a clear in Saved jobs is told apart", async t => {
    const { press, status } = await open(t, "/job-search?tab=saved&q=toronto&type=FULL_TIME", search);
    await act(async () => press("Clear filters"));
    assert.equal(status(), `Showing saved jobs matching toronto, ${one}`);
    await act(async () => press("All jobs"));
    assert.equal(status(), `Showing jobs matching toronto, ${one}`);
  });
});

test("a directory card keeps the focus while it saves, then gives it to the answer", async t => {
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
    inView = "";
    await act(async () => finish({ ok, message }));
    assert.deepEqual([focus(), status()], [message, message]);
    assert.equal(heard, message, "the answer is there when the focus arrives");
    assert.equal(inView, ok ? message : "", "the answer is still on the screen after the refresh");
  };

  await save("Publish my card", "Your directory card is public.");
  await save("Update public card", "Your directory card is public.");
  await save("Update public card", "The name contains an email address.", false);
  await save("Hide card", "Please try again.", false);
  await save("Hide card", "Your card is hidden.");
  assert.equal(button("Hide card"), undefined);
  assert.equal(saves, 5, "a second press while it saves sends nothing");
  assert.deepEqual([false, true, false].map(repeat => enter("Publish my card", repeat)), [true, false, true], "a held Enter presses once");
});

test("Clear pay moves to the pay and says so each time", async t => {
  let type = (_: string) => {};
  // Pay saved as words has no amounts, so the first press changes neither of them.
  const Pay = () => {
    const [salaryMin, set] = useState(""), [cleared, setCleared] = useState(false);
    type = set;
    return el(load("@/components/job-form/PayFields").PayFields, {
      initial: {}, values: { salaryMin }, errors: {}, savedText: cleared ? null : "Competitive", equity: false, example: () => ({}),
      canClear: !!salaryMin || !cleared, cleared, onClear: () => { set(""); setCleared(true); },
    });
  };
  const { press, button, focus, status } = await open(t, "/post-job", () => el(Pay));
  assert.deepEqual([focus(), status()], ["nothing", ""]);
  for (const time of ["first", "second"]) {
    await act(async () => press("Clear pay"));
    assert.deepEqual([focus(), status(), button("Clear pay")], ["Base pay", "Pay cleared", undefined], `the ${time} time`);
    assert.equal(adrift, 0, "the focus is never on nothing in between");
    await act(async () => type("95,000"));
    assert.equal(status(), "", "new pay is not called cleared");
  }
});
