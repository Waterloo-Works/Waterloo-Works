import { strict as assert } from "node:assert";
import { describe, test } from "node:test";
import { accountIdFromAuthCookie } from "./jobs/accountCookie.ts";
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
    bookmark: {
      findMany: async ({ where }: { where: { userId: string } }) => {
        if (readFails) throw new Error("bookmark read failed");
        return [...(saved.get(where.userId) ?? [])].map((jobId) => ({ jobId }));
      },
      findUnique: async ({ where }: { where: { userId_jobId: { userId: string; jobId: string } } }) => {
        const { userId, jobId } = where.userId_jobId;
        return saved.get(userId)?.has(jobId) ? { id: `${userId}:${jobId}` } : null;
      },
      deleteMany: async ({ where }: { where: { userId: string; jobId: string } }) => {
        saved.get(where.userId)?.delete(where.jobId);
      },
    },
    jobAlert: {
      findUnique: async ({ where }: { where: { userId_region: { userId: string; region: string } } }) => {
        const { userId, region } = where.userId_region;
        const active = alerts.get(userId)?.get(region);
        return active === undefined ? null : { id: `${userId}:${region}`, active };
      },
      findMany: async ({ where }: { where: { userId: string } }) =>
        [...(alerts.get(where.userId) ?? [])].map(([region, active]) => ({ region, active })),
      create: async ({ data }: { data: { userId: string; region: string; active: boolean } }) => {
        const map = alerts.get(data.userId) ?? new Map<string, boolean>();
        map.set(data.region, data.active);
        alerts.set(data.userId, map);
      },
      update: async ({ where, data }: { where: { id: string }; data: { active: boolean } }) => {
        const [userId, region] = where.id.split(":");
        alerts.get(userId)?.set(region, data.active);
        return { active: data.active };
      },
    },
  },
};

const actions = () => load<typeof import("../app/actions/bookmarks")>("@/app/actions/bookmarks");
const alertActions = () => load<typeof import("../app/actions/alerts")>("@/app/actions/alerts");
const idsRoute = () => load<{ GET: () => Promise<Response> }>("@/app/api/bookmarks/ids/route");

describe("chosen save and alert state", { concurrency: false }, () => {
test("Save on an already saved job stays saved", async () => {
  account = "ada";
  saved.set("ada", new Set(["infra"]));
  const result = await actions().setBookmark("infra", true);
  assert.deepEqual(result, { success: true, bookmarked: true });
  assert.deepEqual([...(saved.get("ada") ?? [])], ["infra"]);
});

test("Unsave on a job that is already unsaved stays unsaved", async () => {
  account = "ada";
  saved.set("ada", new Set());
  const result = await actions().setBookmark("infra", false);
  assert.deepEqual(result, { success: true, bookmarked: false });
  assert.equal(saved.get("ada")?.size, 0);
});

test("a failed saved-list read is an error, not an empty list", async () => {
  account = "ada";
  saved.set("ada", new Set(["infra"]));
  readFails = true;
  await assert.rejects(() => actions().getSavedJobIds(), /bookmark read failed/);
  const response = await idsRoute().GET();
  assert.equal(response.status, 500);
  readFails = false;
  authError = { status: 503 };
  assert.equal((await idsRoute().GET()).status, 500);
  authError = null;
  account = undefined;
  assert.equal((await idsRoute().GET()).status, 200);
  assert.deepEqual(await (await idsRoute().GET()).json(), { ids: [] });
});

test("only the global alert can be set, and an older region stays", async () => {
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
});

test("a missing session is not a failed read", () => {
  assert.equal(sessionReadFailed(null), false);
  assert.equal(sessionReadFailed({ name: "AuthSessionMissingError", status: 400 }), false);
  assert.equal(sessionReadFailed({ status: 401 }), false);
  assert.equal(sessionReadFailed({ status: 503 }), true);
  assert.equal(sessionReadFailed({}), true);
});

test("the auth cookie names the account now signed in", () => {
  const payload = Buffer.from(JSON.stringify({ user: { id: "ben" } })).toString("base64url");
  assert.equal(accountIdFromAuthCookie(`sb-127-auth-token=base64-${payload}`, "sb-127-auth-token"), "ben");
  assert.equal(accountIdFromAuthCookie("other=1", "sb-127-auth-token"), null);
  assert.equal(accountIdFromAuthCookie("sb-127-auth-token=not-a-session", "sb-127-auth-token"), undefined);
});
});
