// Intent: every deploy starts well inside Cloudflare's one-second limit. Cloudflare parses the whole main script first,
// so the page server must arrive as a module of its own and still work from there. Both real Wrangler configs run here.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createTestHarness } from "wrangler";

const repository = fileURLToPath(new URL("../", import.meta.url));
const folder = mkdtempSync(join(tmpdir(), "page-server-test-"));
// The configs name the live file stores, so nothing here may hold a Cloudflare sign-in: only PATH comes from outside.
const env = { PATH: process.env.PATH, HOME: folder, XDG_CONFIG_HOME: folder, WRANGLER_SEND_METRICS: "false" };
after(() => rmSync(folder, { recursive: true }));

// (module (func (export "add") (param i32 i32) (result i32) local.get 0 local.get 1 i32.add))
const add = Buffer.from("0061736d0100000001070160027f7f017f030201000707010361646400000a09010700200020016a0b", "hex");
const pageServer = `
  import { createHash } from "node:crypto";
  import add from "./add.wasm";
  import font from "./font.bin";
  function theme() { const pick = () => "dark"; return pick(); }
  export const handler = async (request, env, ctx) => Response.json({
    path: new URL(request.url).pathname,
    context: typeof ctx.waitUntil,
    hash: createHash("sha256").update("page").digest("hex"),
    sum: new WebAssembly.Instance(add).exports.add(2, 3),
    font: font.byteLength,
    theme: theme.toString(),
  });`;

/** A small site laid out as OpenNext builds it, deploying with this repository's own config and scripts. */
function site(name: string, config: string, load = "handler.mjs") {
  const root = join(folder, name);
  mkdirSync(join(root, ".open-next/server-functions/default"), { recursive: true });
  mkdirSync(join(root, ".open-next/assets"));
  symlinkSync(join(repository, "scripts"), join(root, "scripts"));
  cpSync(join(repository, config), join(root, config));
  writeFileSync(join(root, "worker.mjs"), `export { default } from "./.open-next/worker.js";`);
  writeFileSync(join(root, ".open-next/worker.js"), `
    export default { async fetch(request, env, ctx) {
      const { handler } = await import("./server-functions/default/${load}");
      return handler(request, env, ctx);
    } };`);
  for (const file of ["handler.mjs", load]) writeFileSync(join(root, ".open-next/server-functions/default", file), pageServer);
  writeFileSync(join(root, ".open-next/server-functions/default/add.wasm"), add);
  writeFileSync(join(root, ".open-next/server-functions/default/font.bin"), "font");
  return root;
}

/** Bundles with the two settings Cloudflare's builds add: the Worker they expect, and the file they read afterwards. */
const bundle = (root: string, config: string, output: string, worker: string) => promisify(execFile)(process.execPath, [
  join(repository, "node_modules/wrangler/bin/wrangler.js"), "deploy", "--dry-run", "--config", config, "--outdir", output,
], { cwd: root, env: { ...env, WRANGLER_CI_OVERRIDE_NAME: worker, WRANGLER_OUTPUT_FILE_PATH: join(root, "deployed.ndjson") } });

for (const [config, worker] of [["wrangler.jsonc", "waterloo-works"], ["wrangler.preview.jsonc", "waterloo-labs-preview"]]) {
  test(`${config} uploads the page server beside a main script without it, and pages still work`, async () => {
    const root = site(config, config);
    const { stdout, stderr } = await bundle(root, config, "first", worker);
    assert.doesNotMatch(stdout + stderr, /Failed to match Worker name/);
    const deployed = readFileSync(join(root, "deployed.ndjson"), "utf8").trim().split("\n").map((line) => JSON.parse(line))
      .filter(({ type }) => type === "deploy").map(({ worker_name }) => worker_name);
    assert.deepEqual(deployed, [worker], "Cloudflare's builds must read about this deploy only");
    await bundle(root, config, "second", worker);
    const modules = (output: string) => Object.fromEntries(readdirSync(join(root, output))
      .filter((name) => /\.(js|wasm|bin)$/.test(name))
      .map((name) => [name, createHash("sha256").update(readFileSync(join(root, output, name))).digest("hex")]));
    assert.deepEqual(Object.keys(modules("first")).map((name) => name.replace(/^\w{40}-/, "")).sort(),
      ["add.wasm", "font.bin", "server.js", "worker.js"]);
    assert.deepEqual(modules("second"), modules("first"), "a second deploy of one build must upload the same modules");
    assert.doesNotMatch(readFileSync(join(root, "first/worker.js"), "utf8"), /createHash/);

    writeFileSync(join(root, "serve.json"), JSON.stringify({
      name: "page-server-test", main: "first/worker.js", no_bundle: true,
      rules: [{ type: "ESModule", globs: ["**/*.js"] }],
      compatibility_date: "2026-11-30", compatibility_flags: ["nodejs_compat"],
    }));
    const server = createTestHarness({ workers: [{ configPath: join(root, "serve.json") }] });
    try {
      await server.listen();
      const page = await (await server.fetch("/explore")).json() as Record<string, unknown>;
      const { theme, ...rest } = page;
      assert.deepEqual(rest, {
        path: "/explore", context: "function", hash: createHash("sha256").update("page").digest("hex"), sum: 5, font: 4,
      });
      // next-themes sends a function's own text to the browser, which has no `__name`.
      assert.doesNotMatch(String(theme), /__name/);
    } finally {
      await server.close();
    }
  });
}

test("a build that loads its page server some other way stops the deploy", async () => {
  const root = site("moved", "wrangler.jsonc", "server.mjs");
  await assert.rejects(bundle(root, "wrangler.jsonc", "output", "waterloo-works"), /no longer loads .*handler\.mjs/);
});
