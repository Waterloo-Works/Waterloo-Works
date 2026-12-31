// Wrangler runs this first for every deploy: `build.command` in wrangler.jsonc and wrangler.preview.jsonc.
// README, "Worker start time", explains why. Argument: the Wrangler config that is deploying.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { unstable_readConfig } from "wrangler";

const [config] = process.argv.slice(2);
if (!config) throw new Error("Name the Wrangler config that is deploying.");
const built = join(dirname(resolve(config)), ".open-next");
const server = "./server-functions/default/handler.mjs";

// `alias` in the config replaces exactly this import. Were it to change, Wrangler would put the page server back into
// the main script and say nothing.
if (!readFileSync(join(built, "worker.js"), "utf8").includes(`import("${server}")`)) {
  throw new Error(`.open-next/worker.js no longer loads ${server}. Update scripts/bundlePageServer.ts and "alias" in ${config}.`);
}

const { compatibility_date, compatibility_flags, keep_names } = unstable_readConfig({ config });
const output = join(built, "page-server");
// Wrangler takes a file without a default export for the old Worker format.
writeFileSync(join(built, "server.mjs"), `export { handler } from "${server}";\nexport default {};\n`);
writeFileSync(join(built, "server.json"), JSON.stringify({
  name: "page-server", main: "server.mjs", compatibility_date, compatibility_flags, keep_names,
}));
// Cloudflare's builds read these files to learn what was deployed, and this deploys nothing.
const { WRANGLER_OUTPUT_FILE_PATH: _path, WRANGLER_OUTPUT_FILE_DIRECTORY: _directory, ...env } = process.env;
execFileSync(process.execPath, [
  fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url)),
  "deploy", "--dry-run", "--config", join(built, "server.json"), "--outdir", output,
], { env, stdio: ["ignore", "ignore", "inherit"] });
writeFileSync(
  join(output, "load.mjs"),
  `export const handler = async (...request) => (await import("./server.js")).handler(...request);\n`,
);
console.log("Bundled the page server as a module of its own.");
