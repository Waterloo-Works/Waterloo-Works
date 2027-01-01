import { strict as assert } from "node:assert";
import { beforeEach, test, type TestContext } from "node:test";
import { act, createElement as el, type ReactElement } from "react";
import { load, loaded } from "./loadTsx.ts";
import { openTestPage, type PageNode } from "./testPage.ts";

// Source: a save or removal answered as not done left the mark on the state that was not stored until the
// saved list loaded again, and that list cannot load while the database is down.

type Answer = { success: true; bookmarked: boolean } | { success: false; error: string };
const refused: Answer = { success: false, error: "Could not update bookmark" };
const answers: Array<(answer: Answer | Error) => void> = [];
const said: string[] = [];
const places: Array<string | undefined> = [];
let list: string[] | null = [];

const ask = () => new Promise<Answer>((resolve, reject) => {
  answers.push(answer => answer instanceof Error ? reject(answer) : resolve(answer));
});
const say = (words: string, options?: { position?: string }) => { said.push(words); places.push(options?.position); };
// Node cannot load the icons. The rest reach the server, another page or the visitor's browser.
Object.assign(loaded, {
  "@/app/actions/bookmarks": { setBookmark: ask, removeBookmark: ask },
  "next/navigation": { useRouter: () => ({ push() {}, refresh() {} }), unstable_isUnrecognizedActionError: () => false },
  "lucide-react": Object.fromEntries(["Bookmark", "BookmarkCheck", "BriefcaseBusiness", "Check", "Clock3", "Copy", "MapPin"].map(name => [name, () => null])),
  "sonner": { toast: Object.assign(say, { error: say }) },
  "posthog-js": { __esModule: true, default: { capture() {} } },
  "@/components/FaviconImage": { __esModule: true, default: () => null },
});
globalThis.fetch = async () => list ? Response.json({ ids: list }) : new Response(null, { status: 500 });

const all = (node: PageNode): PageNode[] => [node, ...node.children.flatMap(all)];

async function open(t: TestContext, view: ReactElement) {
  const place = openTestPage(t);
  const { QueryClient, QueryClientProvider } = load("@tanstack/react-query");
  // Without an end to their keep time, its timers do not hold the test open.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const root = load("react-dom/client").createRoot(place);
  // React draws when act ends, and only a drawn button reads the saved list. That read is waited for in a second act.
  const settle = async (change: () => void) => {
    await act(async () => change());
    await act(async () => {
      do await new Promise(done => setTimeout(done, 5)); while (client.isFetching());
    });
  };
  const draw = (next: ReactElement) => settle(() => root.render(el(QueryClientProvider, { client }, next)));
  await draw(view);
  const buttons = () => all(place).filter(node => node.tagName === "button");
  return {
    draw,
    presses: client.getMutationCache(),
    marks: () => buttons().map(node => node.attributes["aria-label"]),
    press: (index = 0) => settle(() => {
      const button = buttons()[index] as unknown as Record<string, { onClick: () => void }>;
      button[Object.keys(button).find(key => key.startsWith("__reactProps$"))!].onClick();
    }),
    moveTo: (box: PageNode["box"]) => { buttons()[0].box = box; },
    answer: (answer: Answer | Error) => settle(() => answers.shift()!(answer)),
  };
}
const job = (jobId: string, initial = false) => el(load("@/components/BookmarkButton").default, { key: jobId, jobId, initial });

beforeEach(() => { answers.length = 0; said.length = 0; places.length = 0; list = []; });

test("a refused or failed press shows the stored state while the saved list cannot be read", async t => {
  for (const answer of [refused, new Error("connection lost")]) {
    for (const [stored, shown, pressed] of [[[], "Save job", "Remove bookmark"], [["infra"], "Remove bookmark", "Save job"]] as const) {
      list = [...stored];
      const page = await open(t, job("infra"));
      assert.deepEqual(page.marks(), [shown]);
      list = null;
      await page.press();
      assert.deepEqual(page.marks(), [pressed]);
      await page.answer(answer);
      assert.deepEqual(page.marks(), [shown]);
    }
  }
  assert.deepEqual(said, Array(4).fill("Could not update bookmark"));
});

test("two quick presses that are both refused show the stored state, with or without the saved list", async t => {
  for (const atFirst of [["infra"], null]) {
    list = atFirst;
    const page = await open(t, job("infra", true));
    list = null;
    await page.press();
    assert.deepEqual(page.marks(), ["Save job"]);
    await page.press();
    assert.deepEqual(page.marks(), ["Remove bookmark"]);
    await page.answer(refused);
    await page.answer(refused);
    assert.deepEqual(page.marks(), ["Remove bookmark"]);
  }
});

test("a refused press leaves another job's mark alone", async t => {
  const page = await open(t, el("div", null, job("infra"), job("mobile")));
  list = null;
  await page.press(0);
  await page.press(1);
  await page.answer(refused);
  assert.deepEqual(page.marks(), ["Save job", "Remove bookmark"]);
  await page.answer({ success: true, bookmarked: true });
  assert.deepEqual(page.marks(), ["Save job", "Remove bookmark"]);
});

test("a stored press keeps its mark before the saved list loads again", async t => {
  for (const atFirst of [[], null]) {
    list = atFirst;
    const page = await open(t, job("infra"));
    list = null;
    await page.press();
    assert.deepEqual(page.marks(), ["Remove bookmark"]);
    await page.answer({ success: true, bookmarked: true });
    assert.deepEqual(page.marks(), ["Remove bookmark"]);
    await page.press();
    await page.answer({ success: true, bookmarked: false });
    assert.deepEqual(page.marks(), ["Save job"]);
  }
});

// Source: on the Labs job board and Explore each of these messages lay over the lowest mark when it was the one pressed, and on
// narrow pages over a mark near the top of the scrolled board. At the bottom of a narrow sign-in page one covers the form.
test("a message that would cover the mark shows at the other end of the page, except on the way to a narrow sign-in page", async t => {
  const page = await open(t, job("infra"));
  for (const [innerWidth, right, top, place] of [
    [1440, 1360, 803, "top-right"], [1440, 1360, 305, undefined], [360, 340, 30, "bottom-right"], [360, 340, 322, undefined],
    [700, 680, 92, "bottom-right"],
  ] as const) {
    Object.assign(window, { innerWidth, innerHeight: 900, location: { pathname: "/labs/board", search: "" } });
    page.moveTo({ right, top, bottom: top + 36 });
    for (const answer of [{ success: true, bookmarked: true }, { success: true, bookmarked: false }, refused,
      { success: false, error: "" }, { success: false, error: "Not authenticated" }, new Error("connection lost")] as const) {
      await page.press();
      await page.answer(answer);
    }
    assert.deepEqual(said.splice(0), ["Saved", "Removed", "Could not update bookmark", "Could not update bookmark", "Sign in to save",
      "Could not update bookmark"]);
    const signIn = innerWidth < 1024 ? undefined : place;
    assert.deepEqual(places.splice(0), [place, place, place, place, signIn, place]);
  }
});

// Source: at 700 px the job page's message, which covers nothing there, moved to the bottom with the lists' messages.
test("a job page keeps its message at the top", async t => {
  const details = { id: "infra", position: "Designer", company: "Northwind", location: "Remote", contact: "", tags: [], attachments: [], createdAt: new Date() };
  const page = await open(t, el(load("@/components/job-search/JobDetail").JobDetail, { job: details, related: [], initialSaved: false }));
  Object.assign(window, { innerWidth: 700, innerHeight: 800 });
  page.moveTo({ right: 620, top: 92, bottom: 128 });
  await page.press();
  await page.answer({ success: true, bookmarked: true });
  assert.deepEqual([said, places], [["Saved"], [undefined]]);
});

// Job search and the Board draw a button for every job and redraw on each keystroke. Each button that announced its own
// redraw told every other one, a million calls for a thousand jobs.
test("redrawing a list of buttons announces nothing", async t => {
  const jobs = () => el("div", null, job("infra"), job("mobile"));
  const page = await open(t, jobs());
  let announced = 0;
  page.presses.subscribe(() => { announced++; });
  await page.draw(jobs());
  assert.equal(announced, 0);
  await page.press();
  assert.ok(announced > 0);
});

const archived = () => el(load("@/components/ArchivedSavedCard").ArchivedSavedCard, {
  job: { id: "old", position: "Designer", company: "Northwind", location: "Remote", label: "Archived", archivedAt: "2026-12-29", tags: [] },
});

test("removing an archived job while signed out asks to sign in", async t => {
  const page = await open(t, archived());
  await page.press();
  await page.answer({ success: false, error: "Not authenticated" });
  assert.deepEqual(said, ["Sign in to remove"]);
  assert.deepEqual(page.marks(), ["Remove Designer from Saved"]);
});

test("removing the only archived job on a page without a heading leaves the page standing", async t => {
  const page = await open(t, archived());
  await page.press();
  await page.answer({ success: true, bookmarked: false });
  assert.deepEqual(said, ["Removed"]);
  assert.deepEqual(page.marks(), []);
});
