import assert from "node:assert/strict";
import { register } from "node:module";
import { fileURLToPath } from "node:url";
import { test, type TestContext } from "node:test";
import { unstable_readConfig } from "wrangler";
import { ashby, itManager, jobsDatabase } from "./closureFixtures.ts";
import type { Query } from "./closureStore.ts";

type Database = { opened: string[]; closed: number; query?: Query };
type Worker = {
  fetch(request: Request, env: object, ctx: object): Response | Promise<Response>;
  scheduled(controller: { scheduledTime: number; cron: string }, env: object, ctx: object): Promise<void>;
};
const database: Database = { opened: [], closed: 0 };
Object.assign(globalThis, { closureTestDatabase: database });

// Loads the real entry point. A checkout has no build output, and no test may open a database connection.
const stands = {
  "./.open-next/worker.js": `export default { fetch: () => new Response("site") }`,
  "./.open-next/server-functions/default/.next/server/server-reference-manifest.json": "export default { node: {} }",
  pg: `export default { Pool: class {
    constructor({ connectionString, max = 10 }) {
      globalThis.closureTestDatabase.opened.push(...Array(max).fill(connectionString));
    }
    on() {}
    async query(text, values) { return { rows: await globalThis.closureTestDatabase.query(text, values) }; }
    async end() { globalThis.closureTestDatabase.closed++; }
  } }`,
};
const script = (source: string) => "data:text/javascript," + encodeURIComponent(source);
const urls = Object.fromEntries(Object.entries(stands).map(([name, source]) => [name, script(source)]));
register(script(`const urls = ${JSON.stringify(urls)};
  export const resolve = (name, context, next) => urls[name] ? { shortCircuit: true, url: urls[name] } : next(name, context);`));
const { default: worker }: { default: Worker } = await import(new URL("../../worker.mjs", import.meta.url).href);

const config = (name: string) => unstable_readConfig({ config: fileURLToPath(new URL("../../" + name, import.meta.url)) });
const HYPERDRIVE = { connectionString: "postgresql://localhost/unused" };
const controller = { scheduledTime: Date.parse("2026-12-30T10:17:00.000Z"), cron: "17 10 * * *" };

function watch(t: TestContext) {
  Object.assign(database, { opened: [], closed: 0, query: undefined });
  const { get, requests } = ashby();
  t.mock.method(globalThis, "fetch", get);
  t.mock.method(console, "log", () => {});
  return requests;
}

test("the schedule does nothing on preview, off production or without the switch", async t => {
  const requests = watch(t);
  const production = config("wrangler.jsonc").vars, preview = config("wrangler.preview.jsonc").vars;
  const on = { ...production, ASHBY_CLOSURE_CHECK_ENABLED: "1" };
  for (const env of [
    { ...production, ASHBY_CLOSURE_CHECK_ENABLED: "0" }, preview, {}, { ...production, ASHBY_CLOSURE_CHECK_ENABLED: undefined },
    { ...production, ASHBY_CLOSURE_CHECK_ENABLED: "true" },
    { ...preview, ASHBY_CLOSURE_CHECK_ENABLED: "1" }, { ...on, NEXT_PUBLIC_IS_PREVIEW: "1" },
    { ...on, NEXT_PUBLIC_APP_URL: "http://localhost:3000" }, { ...on, NEXT_PUBLIC_APP_URL: undefined },
  ]) await worker.scheduled(controller, { ...env, HYPERDRIVE }, {});
  assert.deepEqual([requests.length, database.opened.length], [0, 0]);
});

test("switched on in production, the schedule checks once and closes its connection", async t => {
  const requests = watch(t);
  const { query, addJob, flags } = await jobsDatabase();
  database.query = query;
  await addJob("it", itManager);
  const env = { ...config("wrangler.jsonc").vars, ASHBY_CLOSURE_CHECK_ENABLED: "1", HYPERDRIVE };
  await worker.scheduled(controller, env, {});
  assert.deepEqual((await flags()).map(flag => flag.jobId), ["it"]);
  assert.deepEqual([requests.length, database.opened, database.closed], [4, [HYPERDRIVE.connectionString], 1]);
  await worker.scheduled(controller, env, {});
  assert.deepEqual([requests.length, database.closed], [4, 2]);
  await assert.rejects(worker.scheduled(controller, { ...env, HYPERDRIVE: undefined }, {}), /HYPERDRIVE/);
});

test("preview has neither the switch nor a schedule", () => {
  const { vars, triggers } = config("wrangler.preview.jsonc");
  assert.deepEqual([vars.ASHBY_CLOSURE_CHECK_ENABLED, triggers.crons ?? []], [undefined, []]);
});

test("no web address starts a check", async t => {
  const requests = watch(t);
  const env = { ...config("wrangler.jsonc").vars, ASHBY_CLOSURE_CHECK_ENABLED: "1", HYPERDRIVE };
  for (const path of ["/__scheduled?cron=17+10+*+*+*", "/cdn-cgi/handler/scheduled", "/scheduled", "/api/jobs/closures"])
    for (const method of ["GET", "POST"])
      assert.equal(await (await worker.fetch(new Request("https://waterloo.app" + path, { method }), env, {})).text(), "site");
  assert.deepEqual([requests.length, database.opened.length], [0, 0]);
});
