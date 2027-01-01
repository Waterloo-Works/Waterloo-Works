import { strict as assert } from "node:assert";
import { beforeEach, describe, test } from "node:test";
import { AuthRetryableFetchError, AuthUnknownError } from "@supabase/supabase-js";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { sessionReadFailed } from "./jobs/sessionRead.ts";
import { load, loaded } from "./loadTsx.ts";

// Source: pressing Save on a page that still shows Save must leave the job saved, and a failed
// saved-list read must not look like an empty list. A job alert press sets the shown state and
// leaves an older region row alone.

let account: string | undefined;
let authError: { status?: number; name?: string } | null = null;
let readFails = false;
const saved = new Map<string, Set<string>>();
const alerts = new Map<string, Map<string, boolean>>();

loaded["@/utils/supabase/server"] = {
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: account ? { id: account } : null }, error: authError }) },
  }),
};
loaded["@/utils/prisma"] = {
  prisma: {
    $transaction: async (run: (tx: { $queryRaw: () => Promise<Array<{ status: string }>>; bookmark: { create: (args: { data: { userId: string; jobId: string } }) => Promise<void> } }) => Promise<void>) => {
      await run({
        $queryRaw: async () => [{ status: "APPROVED" }],
        bookmark: {
          create: async ({ data }) => {
            const rows = saved.get(data.userId) ?? new Set<string>();
            rows.add(data.jobId);
            saved.set(data.userId, rows);
          },
        },
      });
    },
    bookmark: {
      findMany: async ({ where }: { where: { userId: string } }) => {
        if (readFails) throw new Error("bookmark read failed");
        return [...(saved.get(where.userId) ?? [])].map((jobId) => ({ jobId }));
      },
      findUnique: async ({ where }: { where: { userId_jobId: { userId: string; jobId: string } } }) => {
        if (readFails) throw new Error("bookmark read failed");
        const { userId, jobId } = where.userId_jobId;
        return saved.get(userId)?.has(jobId) ? { id: `${userId}:${jobId}` } : null;
      },
      deleteMany: async ({ where }: { where: { userId: string; jobId: string } }) => {
        saved.get(where.userId)?.delete(where.jobId);
      },
    },
    jobAlert: {
      upsert: async ({ where, create, update }: { where: { userId_region: { userId: string; region: string } }; create: { userId: string; region: string; active: boolean }; update: { active: boolean } }) => {
        const { userId, region } = where.userId_region;
        const map = alerts.get(userId) ?? new Map<string, boolean>();
        map.set(region, map.has(region) ? update.active : create.active);
        alerts.set(userId, map);
      },
    },
  },
};

const actions = () => load<typeof import("../app/actions/bookmarks")>("@/app/actions/bookmarks");
const alertActions = () => load<typeof import("../app/actions/alerts")>("@/app/actions/alerts");
const idsRoute = () => load<{ GET: () => Promise<Response> }>("@/app/api/bookmarks/ids/route");

describe("chosen save and alert state", { concurrency: false }, () => {
beforeEach(() => { authError = null; readFails = false; });

test("a new save stays saved, and a second press does not add another row", async () => {
  account = "ada";
  saved.set("ada", new Set());
  const first = await actions().setBookmark("infra", true);
  const second = await actions().setBookmark("infra", true);
  assert.deepEqual(first, { success: true, bookmarked: true });
  assert.deepEqual(second, { success: true, bookmarked: true });
  assert.deepEqual([...(saved.get("ada") ?? [])], ["infra"]);
});

test("removing a saved job stays unsaved on a second press", async () => {
  account = "ada";
  saved.set("ada", new Set(["mobile"]));
  const first = await actions().setBookmark("mobile", false);
  const second = await actions().setBookmark("mobile", false);
  assert.deepEqual(first, { success: true, bookmarked: false });
  assert.deepEqual(second, { success: true, bookmarked: false });
  assert.equal(saved.get("ada")?.size, 0);
});

test("a failed saved-list read is an error, not an empty list", async () => {
  account = "ada";
  saved.set("ada", new Set(["infra"]));
  readFails = true;
  await assert.rejects(() => actions().getSavedJobIds(), /bookmark read failed/);
  assert.equal((await actions().getBookmarkedJobIds()).size, 0);
  const response = await idsRoute().GET();
  assert.equal(response.status, 500);
  readFails = false;
  authError = { status: 503 };
  assert.equal((await idsRoute().GET()).status, 500);
  authError = new AuthRetryableFetchError("fetch failed", 0);
  assert.equal((await idsRoute().GET()).status, 500);
  authError = new AuthUnknownError("Unexpected token <", {});
  assert.equal((await idsRoute().GET()).status, 500);
  authError = null;
  account = undefined;
  assert.equal((await idsRoute().GET()).status, 200);
  assert.deepEqual(await (await idsRoute().GET()).json(), { ids: [] });
});

test("a press during an unreachable sign-in read asks to try again, not to sign in", async () => {
  account = "ada";
  saved.set("ada", new Set(["infra"]));
  authError = new AuthUnknownError("Unexpected token <", {});
  assert.deepEqual(await actions().setBookmark("infra", false), { success: false, error: "Could not update bookmark" });
  assert.equal(saved.get("ada")?.has("infra"), true);
  assert.deepEqual(await alertActions().setRegionAlert("ALL", true), { success: false, error: "Could not update alerts" });
});

test("a save the server cannot make says only that the bookmark was not updated", async () => {
  account = "ada";
  saved.set("ada", new Set());
  const refused = { success: false, error: "Could not update bookmark" };
  const both = async () => [await actions().setBookmark("infra", true), await actions().toggleBookmark("infra")];
  readFails = true;
  assert.deepEqual(await both(), [refused, refused]);
  readFails = false;
  const { prisma } = loaded["@/utils/prisma"] as { prisma: { bookmark?: object } };
  const model = prisma.bookmark;
  prisma.bookmark = undefined;
  try {
    assert.deepEqual(await both(), [refused, refused]);
  } finally {
    prisma.bookmark = model;
  }
  assert.equal(saved.get("ada")?.size, 0);
});

test("only the global alert can be set, and a first row stores the asked state", async () => {
  account = "ada";
  alerts.set("ada", new Map([["ALL", true], ["Ontario", true]]));
  const alertsApi = alertActions();
  assert.equal((await alertsApi.setRegionAlert("North", true)).success, false);
  assert.equal((await alertsApi.setRegionAlert("ALL", "false")).success, false);
  assert.equal((await alertsApi.setRegionAlert("Ontario", false)).success, false);
  const off = await alertsApi.setRegionAlert("ALL", false);
  assert.deepEqual(off, { success: true, active: false });
  assert.equal(alerts.get("ada")?.get("ALL"), false);
  assert.equal(alerts.get("ada")?.get("Ontario"), true);
  assert.equal(alerts.get("ada")?.has("North"), false);
  account = "cara";
  const on = await alertsApi.setRegionAlert("ALL", true);
  assert.deepEqual(on, { success: true, active: true });
  assert.equal(alerts.get("cara")?.get("ALL"), true);
  assert.equal((await alertsApi.setRegionAlert("ALL", true)).active, true);
});

test("a missing session is not a failed read, and a refused connection is", () => {
  assert.equal(sessionReadFailed(null), false);
  assert.equal(sessionReadFailed({ name: "AuthSessionMissingError", status: 400 }), false);
  assert.equal(sessionReadFailed({ status: 401 }), false);
  assert.equal(sessionReadFailed({ status: 429 }), true);
  assert.equal(sessionReadFailed({ status: 503 }), true);
  assert.equal(sessionReadFailed(new AuthRetryableFetchError("fetch failed", 0)), true);
  assert.equal(sessionReadFailed(new AuthUnknownError("Unexpected token <", {})), true);
});

test("Save sends the state the button showed and answers in one line", async () => {
  const sent: Array<{ jobId: string; wanted: boolean }> = [];
  const said: unknown[][] = [];
  loaded["@/hooks/useBookmarks"] = {
    useBookmarkedIds: () => ({ data: undefined, waiting: [] }),
    useToggleBookmark: () => ({
      mutateAsync: async (input: { jobId: string; wanted: boolean }) => {
        sent.push(input);
        return { success: true, bookmarked: input.wanted };
      },
    }),
  };
  loaded["next/navigation"] = { useRouter: () => ({ push() {}, refresh() {} }) };
  loaded["lucide-react"] = { Bookmark: () => null, BookmarkCheck: () => null };
  loaded["sonner"] = { toast: Object.assign((...words: unknown[]) => { said.push(words); }, { error() {} }) };
  loaded["posthog-js"] = { __esModule: true, default: { capture() {} } };
  const jsx = load("react/jsx-runtime");
  let press: (() => void) | undefined;
  const watch = (type: unknown, props: { onClick?: () => void } | null) => {
    if (type === "button" && props?.onClick) press = props.onClick;
  };
  loaded["react/jsx-runtime"] = {
    ...jsx,
    jsx(type: unknown, props: { onClick?: () => void } | null, key: unknown) {
      watch(type, props);
      return jsx.jsx(type, props, key);
    },
    jsxs(type: unknown, props: { onClick?: () => void } | null, key: unknown) {
      watch(type, props);
      return jsx.jsxs(type, props, key);
    },
  };
  delete loaded["@/components/BookmarkButton"];
  const Button = load("@/components/BookmarkButton").default;
  renderToString(createElement(Button, { jobId: "infra", initial: false }));
  press?.();
  renderToString(createElement(Button, { jobId: "mobile", initial: true }));
  press?.();
  for (let i = 0; i < 5; i++) await Promise.resolve();
  assert.deepEqual(sent, [
    { jobId: "infra", wanted: true },
    { jobId: "mobile", wanted: false },
  ]);
  assert.deepEqual(said, [["Saved", { position: undefined }], ["Removed", { position: undefined }]]);
});
});
