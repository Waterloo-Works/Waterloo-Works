// Wrangler runs this before it uploads a release: `build.command` in wrangler.jsonc and wrangler.preview.jsonc.
// README, "Files during a deploy", explains the store. Arguments: the Wrangler config, then optionally where the
// store is, such as `--local --persist-to <folder>` for a trial. Without them it writes to Cloudflare.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { builtFiles } from "../lib/releaseFiles.ts";

// Seconds. The live release's files must outlast the longest gap between two deploys, or the next one finds them gone.
const kept = 180 * 24 * 60 * 60;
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
    // No `ps` here. Storing files for a dry run is harmless; skipping a real deploy's is not.
  }
  return false;
}

function releaseFiles() {
  const directory = join(dirname(resolve(config)), ".open-next/assets");
  return readdirSync(directory, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => {
    const file = join(entry.parentPath, entry.name);
    return {
      key: `/${relative(directory, file).split(sep).join("/")}`,
      value: readFileSync(file, "base64"),
      base64: true,
      expiration_ttl: kept,
      metadata: { type: types[extname(file).toLowerCase()] ?? "application/octet-stream" },
    };
  });
}

/** Public files this release removed. Pages from the release before still show them, so they stay for one more hour. */
function retiredFiles(current: Set<string>) {
  const stored: { name: string; expiration: number; metadata: { type: string } }[] = JSON.parse(kv("key", "list").toString());
  const soon = Date.now() / 1000 + retired;
  return stored
    .filter(({ name, expiration }) => !name.startsWith(builtFiles) && !current.has(name) && expiration > soon)
    .map(({ name, metadata }) => ({
      key: name, value: kv("key", "get", name).toString("base64"), base64: true, expiration_ttl: retired, metadata,
    }));
}

const uploads = ["deploy", "versions upload"].includes(process.env.WRANGLER_COMMAND ?? "");
if (uploads && !isDryRun()) {
  const files = releaseFiles();
  const entries = [...files, ...retiredFiles(new Set(files.map(({ key }) => key)))];
  const folder = mkdtempSync(join(tmpdir(), "release-files-"));
  try {
    const list = join(folder, "files.json");
    writeFileSync(list, JSON.stringify(entries));
    // A failure here stops Wrangler before it uploads anything, so the live release stays as it was.
    kv("bulk", "put", list);
  } finally {
    rmSync(folder, { recursive: true });
  }
  console.log(`Stored ${entries.length} files of this release for pages from other releases.`);
}
