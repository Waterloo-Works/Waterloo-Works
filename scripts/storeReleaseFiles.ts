// Wrangler runs this before it uploads a release: `build.command` in wrangler.jsonc and wrangler.preview.jsonc.
// README, "Files during a deploy", explains the store. Arguments: the Wrangler config, then optionally where the
// store is, such as `--local --persist-to <folder>` for a trial. Without them it writes to Cloudflare.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { actionNames, storedActions } from "../lib/releaseActions.ts";
import { builtFiles } from "../lib/releaseFiles.ts";

// Seconds. The live release's files must outlast the longest gap between two deploys, or the next one finds them gone.
// Preview's eight or so builds a day add up to 2.5 MB each, so a month of them fits the 1 GB that Workers KV includes.
const kept = 30 * 24 * 60 * 60;
const retired = 60 * 60;

const types: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".ico": "image/vnd.microsoft.icon",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
};

interface Entry { key: string; value: string; base64: true; expiration: number; metadata: { type: string } }
interface Stored { name: string; expiration: number; metadata: { type: string } }

const [config, ...where] = process.argv.slice(2);
if (!config) throw new Error("Name the Wrangler config whose store to fill.");
const wranglerPath = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));

function kv(...command: string[]) {
  return execFileSync(process.execPath, [
    wranglerPath, "kv", ...command, "--binding", "RELEASE_FILES", "--config", config, ...(where.length ? where : ["--remote"]),
  ], { stdio: ["ignore", "pipe", "inherit"], maxBuffer: 64 * 1024 * 1024 });
}

/** Wrangler also runs this for `deploy --dry-run`, and only its own command line says so. */
function isDryRun() {
  try {
    for (let pid = process.ppid; pid > 1;) {
      const [, parent, command] = /^\s*(\d+)\s+(.*)/.exec(
        execFileSync("ps", ["-ww", "-o", "ppid=,args=", "-p", String(pid)], { encoding: "utf8" }),
      ) ?? [];
      if (/\bwrangler-dist\b/.test(command)) return /\s--dry-?run\b/i.test(command);
      pid = Number(parent);
    }
  } catch {
    // No `ps` here, so this counts as a deploy. A dry run then stores its files and starts the last hour of public
    // files this checkout lacks, even ones the live release has. A real deploy taken for a dry run would go live
    // with none of its files stored.
  }
  return false;
}

const output = join(dirname(resolve(config)), ".open-next");

function releaseFiles(expiration: number): Entry[] {
  const directory = join(output, "assets");
  return readdirSync(directory, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => {
    const file = join(entry.parentPath, entry.name);
    return {
      key: `/${relative(directory, file).split(sep).join("/")}`,
      value: readFileSync(file, "base64"),
      base64: true,
      expiration,
      metadata: { type: types[extname(file).toLowerCase()] ?? "application/octet-stream" },
    };
  });
}

function releaseActions(expiration: number): Entry[] {
  const manifest = join(output, "server-functions/default/.next/server/server-reference-manifest.json");
  return actionNames(JSON.parse(readFileSync(manifest, "utf8"))).map(({ id, name }) => ({
    key: storedActions + id, value: Buffer.from(name).toString("base64"), base64: true, expiration, metadata: { type: "text/plain" },
  }));
}

/** Public files this release removed. Pages from the release before still show them, so they stay for one more hour. */
function retiredFiles(files: Entry[], stored: Stored[]): Entry[] {
  const current = new Set(files.map(({ key }) => key));
  const expiration = Math.floor(Date.now() / 1000) + retired;
  return stored
    .filter(({ name }) => !name.startsWith(builtFiles) && !name.startsWith(storedActions) && !current.has(name))
    .filter((file) => file.expiration > expiration)
    .map(({ name, metadata }) => ({
      key: name, value: kv("key", "get", name).toString("base64"), base64: true, expiration, metadata,
    }));
}

/**
 * Stores files and returns all the store then holds. Cloudflare can call a write done and leave some files out, and
 * Wrangler hides that, so only a file listed with the expiration written here counts as stored. The rest are tried
 * again, as Cloudflare asks. A throw stops Wrangler before it uploads anything, so the live release stays as it was.
 */
function put(entries: Entry[], folder: string) {
  const list = join(folder, "files.json");
  let left = entries;
  for (let tries = 0; tries < 3; tries++) {
    writeFileSync(list, JSON.stringify(left));
    kv("bulk", "put", list);
    const stored: Stored[] = JSON.parse(kv("key", "list").toString());
    const expirations = new Map(stored.map(({ name, expiration }) => [name, expiration]));
    left = left.filter(({ key, expiration }) => expirations.get(key) !== expiration);
    if (!left.length) return stored;
  }
  throw new Error(`The store did not keep ${left.length} of ${entries.length} files, such as ${left[0].key}.`);
}

const uploads = ["deploy", "versions upload"].includes(process.env.WRANGLER_COMMAND ?? "");
if (uploads && !isDryRun()) {
  const expiration = Math.floor(Date.now() / 1000) + kept;
  const files = releaseFiles(expiration);
  const actions = releaseActions(expiration);
  const folder = mkdtempSync(join(tmpdir(), "release-files-"));
  try {
    const retiring = retiredFiles(files, put([...files, ...actions], folder));
    if (retiring.length) put(retiring, folder);
  } finally {
    rmSync(folder, { recursive: true });
  }
  console.log(`Stored ${files.length} files and ${actions.length} actions of this release for pages from other releases.`);
}
