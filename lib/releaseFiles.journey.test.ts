// Intent: a page opened or already open while a new version rolls out loads without a missing file, and its forms and
// buttons still work. The file names are from the Dec 30, 2026 release that showed Job search as an error page, and the
// store is Wrangler's local one.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import { storedActions, withStoredActions, type ActionManifest, type ReleaseActionStore } from "./releaseActions.ts";
import { withStoredFiles, type ReleaseFileStore } from "./releaseFiles.ts";

const repository = fileURLToPath(new URL("../", import.meta.url));
const script = join(repository, "scripts/storeReleaseFiles.ts");
const actionList = ".open-next/server-functions/default/.next/server/server-reference-manifest.json";
const icon = "/company-icons/whop.com.37cec702b0b2.png";
const oldSearch = "/_next/static/chunks/app/(shell)/job-search/page-652c4bc75794fa5b.js";
const newSearch = "/_next/static/chunks/app/(shell)/job-search/page-759e7354c2de5302.js";
const newJob = "/_next/static/chunks/app/(shell)/jobs/[id]/page-97ea371bab22c49b.js";
const oldStyles = "/_next/static/css/9f88ce44b44f29de.css";

// Each release gives its actions new ids. The first two characters stand for the arguments the action takes.
const id = (args: string, release: string) => args + release.repeat(40);
const action = (exportedName: string, filename = "app/actions/feedback.ts") => ({ filename, exportedName });
const oldActions = {
  [id("60", "a")]: action("sendFeedback"),
  [id("40", "b")]: action("renamedLater"),
  [id("40", "c")]: action("takesMoreLater"),
  [id("00", "d")]: action("$$RSC_SERVER_ACTION_0", "app/page.tsx"),
};
const newActions = {
  [id("60", "e")]: action("sendFeedback"),
  [id("40", "f")]: action("renamed"),
  [id("60", "1")]: action("takesMoreLater"),
  [id("00", "2")]: action("$$RSC_SERVER_ACTION_0", "app/page.tsx"),
  [id("60", "3")]: action("sendFeedback", "app/actions/other.ts"),
};

const folder = mkdtempSync(join(tmpdir(), "release-files-test-"));
const state = join(folder, "state");
const env = { ...process.env, HOME: folder, XDG_CONFIG_HOME: folder, WRANGLER_SEND_METRICS: "false" };
const run = (args: string[], cwd: string, extra = {}) =>
  promisify(execFile)(process.execPath, args, { cwd, env: { ...env, ...extra } });

function release(name: string, files: Record<string, string>, publicFiles: string[], store = state, actions: ActionManifest["node"] = {}) {
  const root = join(folder, name);
  mkdirSync(join(root, dirname(actionList)), { recursive: true });
  writeFileSync(join(root, actionList), JSON.stringify({ node: actions, edge: {} }));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, ".open-next/assets", path)), { recursive: true });
    writeFileSync(join(root, ".open-next/assets", path), text);
  }
  for (const path of publicFiles) cpSync(join(repository, "public", path), join(root, ".open-next/assets", path));
  writeFileSync(join(root, "worker.js"), "export default { fetch: () => new Response() };");
  writeFileSync(join(root, "wrangler.json"), JSON.stringify({
    name: "release-files-test", main: "worker.js", compatibility_date: "2026-11-30",
    assets: { directory: ".open-next/assets" },
    kv_namespaces: [{ binding: "RELEASE_FILES", id: "release-files-test" }],
    build: { command: `"${process.execPath}" "${script}" wrangler.json --local --persist-to "${store}"` },
  }));
  return root;
}

const deploy = (root: string, store = state, extra = {}) =>
  run([script, "wrangler.json", "--local", "--persist-to", store], root, { WRANGLER_COMMAND: "deploy", ...extra });

let next: string;
type LocalStore = ReleaseFileStore & ReleaseActionStore & { list(): Promise<{ keys: { name: string; expiration: number }[] }> };
let proxy: PlatformProxy<{ RELEASE_FILES: LocalStore }>;
let store: LocalStore;
const missing = async () => new Response("Page not found", { status: 404 });
const ask = (path: string, site = missing) => withStoredFiles(new Request(`https://waterloo.app${path}`), store, site);

before(async () => {
  await deploy(release("old", { [oldSearch]: "old search", [oldStyles]: "old styles" }, ["/favicon.ico", icon], state, oldActions));
  next = release("new", { [newSearch]: "new search", [newJob]: "new job" }, ["/favicon.ico"], state, newActions);
  await deploy(next);
  proxy = await getPlatformProxy({ configPath: join(next, "wrangler.json"), persist: { path: join(state, "v3") } });
  store = proxy.env.RELEASE_FILES;
});

after(async () => {
  await proxy?.dispose();
  rmSync(folder, { recursive: true });
});

test("a page from either release gets the scripts, styles and pictures only the other release holds", async () => {
  for (const [path, type, text] of [
    ["/_next/static/chunks/app/(shell)/job-search/page-759e7354c2de5302.js?dpl=11b5520", "text/javascript; charset=utf-8", "new search"],
    ["/_next/static/chunks/app/(shell)/jobs/%5Bid%5D/page-97ea371bab22c49b.js", "text/javascript; charset=utf-8", "new job"],
    ["/_next/static/chunks/app/(shell)/job-search/page-652c4bc75794fa5b.js", "text/javascript; charset=utf-8", "old search"],
    ["/_next/static/css/9f88ce44b44f29de.css", "text/css; charset=utf-8", "old styles"],
  ]) {
    const response = await ask(path);
    assert.deepEqual([response.status, response.headers.get("content-type"), await response.text()], [200, type, text], path);
  }
  for (const path of [icon, `/_next/image?url=${encodeURIComponent(icon)}&w=640&q=75`]) {
    const picture = await ask(path);
    assert.equal(picture.headers.get("content-type"), "image/png", path);
    assert.deepEqual(Buffer.from(await picture.arrayBuffer()), readFileSync(join(repository, "public", icon)));
  }
});

/** Presses a button that calls an action, on the release that has `actions`, and returns the answer and what ran. */
async function press(called: string, actions: ActionManifest["node"], answer = () => new Response("done")) {
  const ran: (string | null)[] = [];
  const request = new Request("https://waterloo.app/feedback", { method: "POST", body: "typed text", headers: { "next-action": called } });
  const response = await withStoredActions(request, store, { node: actions }, async (request) => {
    ran.push(request.headers.get("next-action"), request.headers.get("x-action-forwarded"), await request.text());
    return answer();
  });
  return { response, ran };
}

test("a form on a page from either release reaches the same action on the other, with what was typed", async () => {
  const toNew = await press(id("60", "a"), newActions);
  assert.deepEqual(toNew.ran, [id("60", "e"), "1", "typed text"]);
  assert.equal(await toNew.response.text(), "done");
  assert.deepEqual((await press(id("60", "e"), oldActions)).ran, [id("60", "a"), "1", "typed text"]);
  // A page asks for the page drawn again only from its own release.
  assert.deepEqual((await press(id("60", "e"), newActions)).ran, [id("60", "e"), null, "typed text"]);
});

test("an action that a release renamed, changed or only numbered is never swapped for another", async (t) => {
  const errors = t.mock.method(console, "error", () => {});
  for (const called of [id("40", "b"), id("40", "c"), id("00", "d"), id("60", "9"), "sendFeedback", "a".repeat(600)]) {
    assert.deepEqual((await press(called, newActions)).ran, [called, null, "typed text"], called);
  }
  assert.equal(errors.mock.callCount(), 0);
  const failing = { get: () => Promise.reject(new Error("no answer")) };
  const request = new Request("https://waterloo.app/feedback", { method: "POST", headers: { "next-action": id("60", "a") } });
  const response = await withStoredActions(request, failing, { node: newActions }, missing);
  assert.equal(response.status, 404);
  assert.equal(errors.mock.callCount(), 1);
});

test("an action that moves to another page sends a page from another release there in full", async () => {
  const moved = () => new Response("the next page, drawn", {
    status: 303, headers: { "content-type": "text/x-component", "x-action-redirect": "/;push", "set-cookie": "session=; Max-Age=0" },
  });
  const { response } = await press(id("60", "a"), newActions, moved);
  assert.deepEqual([response.status, response.headers.get("x-action-redirect"), response.headers.get("set-cookie"), await response.text()],
    [303, "/;push", "session=; Max-Age=0", ""]);
  // Next's browser code reads any other type as a page to load in full.
  assert.equal(response.headers.get("content-type"), "text/plain");
  assert.equal(await (await press(id("60", "e"), newActions, moved)).response.text(), "the next page, drawn");
});

test("a removed public file goes an hour after the deploy that removed it, and gives way to a page at its address", async () => {
  const expirations = async () => Object.fromEntries((await store.list()).keys.map(({ name, expiration }) => [name, expiration]));
  const left = Object.fromEntries(Object.entries(await expirations()).map(([name, at]) => [name, at - Date.now() / 1000]));
  assert.ok(left[icon] > 3000 && left[icon] <= 3600, `${left[icon]} seconds left`);
  for (const path of ["/favicon.ico", oldSearch, newSearch, storedActions + id("60", "a"), storedActions + id("60", "e")]) assert.ok(left[path] > 29 * 24 * 60 * 60, path);
  const goes = (await expirations())[icon];
  await deploy(next);
  assert.equal((await expirations())[icon], goes, "another deploy within the hour must not keep it longer");
  assert.equal(await (await ask(icon, async () => new Response("a page"))).text(), "a page");
});

test("a file no release has and a failed store read leave the site's own answer", async (t) => {
  const errors = t.mock.method(console, "error", () => {});
  for (const path of ["/_next/static/chunks/unknown.js", "/_next/static/%E0%A4%A.js", "/wp-login.php"]) {
    assert.equal((await ask(path)).status, 404, path);
  }
  assert.equal(errors.mock.callCount(), 0);
  // The store refuses a key over 512 bytes.
  assert.equal((await ask(`/_next/static/${"a".repeat(600)}.js`)).status, 404);
  assert.equal(errors.mock.callCount(), 1);
});

test("a store that leaves a file out gets it again, and stops the deploy if it still does", async () => {
  // Cloudflare calls such a write done, and so does Wrangler. This loses a file on its way into `kv bulk put`.
  const hook = join(folder, "lose-a-file.mjs");
  writeFileSync(hook, `
    import { existsSync, readFileSync, writeFileSync } from "node:fs";
    const list = process.argv[process.argv.indexOf("bulk") + 2];
    const lost = process.env.LOST_ONCE;
    if (process.argv.includes("bulk") && !(lost && existsSync(lost))) {
      const files = JSON.parse(readFileSync(list, "utf8")).map((file) => file.key === "${newJob}" ? { ...file, key: "/lost" } : file);
      writeFileSync(list, JSON.stringify(files));
      if (lost) writeFileSync(lost, "");
    }`);
  const losing = { NODE_OPTIONS: `--import=${pathToFileURL(hook)}` };
  const root = release("lossy", { [newSearch]: "new search", [newJob]: "new job" }, []);
  await Promise.all([
    deploy(root, join(folder, "lost-once"), { ...losing, LOST_ONCE: join(folder, "lost") }),
    assert.rejects(deploy(root, join(folder, "lost-always"), losing), /did not keep 1 of 2 files, such as .*97ea371bab22c49b\.js/),
  ]);
});

test("a deploy stops when it cannot read the release's actions", async () => {
  const root = release("no-actions", { [newSearch]: "new search" }, []);
  rmSync(join(root, actionList));
  const untouched = join(folder, "no-actions-state");
  await assert.rejects(deploy(root, untouched), /ENOENT.*server-reference-manifest\.json/);
  assert.equal(existsSync(untouched), false);
});

test("a dry run stores nothing", async () => {
  const untouched = join(folder, "dry-run-state");
  const root = release("dry-run", { [newSearch]: "new search" }, [], untouched);
  const { stdout } = await run([join(repository, "node_modules/wrangler/bin/wrangler.js"), "deploy", "--dry-run"], root);
  assert.match(stdout, /storeReleaseFiles[\s\S]*--dry-run: exiting now/);
  assert.equal(existsSync(untouched), false);
});
