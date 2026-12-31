import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

type Scripts = Record<string, string>;

function isFileArg(arg: string): boolean {
  return !arg.startsWith("-") && arg.includes("/") && arg.includes(".");
}

function unresolved(scripts: Scripts, hasFile: (path: string) => boolean, bins: Set<string>, guides: string[]): string[] {
  const problems: string[] = [];
  const named = new Set(Object.keys(scripts));
  for (const [name, script] of Object.entries(scripts)) {
    for (const part of script.split("&&")) {
      const tokens = part.trim().split(/\s+/).filter(Boolean);
      const token = tokens[0];
      if (!token) {
        problems.push(`${name} is empty`);
        continue;
      }
      if (token !== "node" && token !== "npx" && token !== "pnpm" && !bins.has(token)) {
        problems.push(`${name} runs ${token}, which is not installed`);
      }
      if (token === "pnpm" && tokens[1] === "run" && tokens[2] && !named.has(tokens[2])) {
        problems.push(`${name} calls missing ${tokens[2]}`);
      }
      for (const arg of tokens.slice(1)) {
        if (isFileArg(arg) && !hasFile(arg)) problems.push(`${name} names missing ${arg}`);
      }
    }
  }
  for (const guide of guides) {
    for (const match of guide.matchAll(/\bpnpm(?:\s+run)?\s+([A-Za-z0-9:._-]+)/g)) {
      const command = match[1];
      if (command === "run" || command === "install" || command === "exec") continue;
      if (command === "tsx" || !named.has(command)) problems.push(`guide names pnpm ${command}`);
    }
  }
  return problems;
}

function assertContentScript(script: string) {
  const generate = script.indexOf("prisma generate");
  const run = script.indexOf("ts-node scripts/generate-content.ts");
  assert.ok(generate >= 0 && run > generate, script);
}

function assertStarted(output: string) {
  assert.match(output, /Starting content generation/);
}

function assertCleaned(dir: string, status: number | null) {
  assert.equal(status, 0);
  assert.equal(existsSync(join(dir, ".next")), false);
}

function nodeEval(script: string): string {
  const match = /^node -e (?:"([^"]*)"|'([^']*)')$/.exec(script);
  assert.ok(match, script);
  return match[1] ?? match[2];
}

function readPackage(dir: string): { scripts: Scripts } {
  return JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { scripts: Scripts };
}

const pkg = readPackage(root);
function markdown(dir: string, prefix = ""): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (name.name === "node_modules" || name.name === ".git" || name.name === ".next") continue;
    const relative = prefix ? `${prefix}/${name.name}` : name.name;
    if (name.isDirectory()) found.push(...markdown(join(dir, name.name), relative));
    else if (name.name.endsWith(".md")) found.push(readFileSync(join(dir, name.name), "utf8"));
  }
  return found;
}

function hasProjectFile(relative: string): boolean {
  if (!relative.includes("*")) return existsSync(join(root, relative));
  const slash = relative.lastIndexOf("/");
  const dir = slash >= 0 ? join(root, relative.slice(0, slash)) : root;
  const pattern = slash >= 0 ? relative.slice(slash + 1) : relative;
  if (!existsSync(dir)) return false;
  const expression = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
  return readdirSync(dir).some(name => expression.test(name));
}

const bins = new Set(readdirSync(join(root, "node_modules", ".bin")));
const guides = markdown(root);

test("package scripts and guides name installed runners and files", () => {
  assert.deepEqual(unresolved(pkg.scripts, hasProjectFile, bins, guides), []);
});

test("a missing runner or guide command fails the check", () => {
  const broken = unresolved(
    { jobs: "tsx scripts/jobs-cli.ts", build: "pnpm run generate:share" },
    () => false,
    new Set(["ts-node"]),
    ["pnpm seo:submit:indexnow\npnpm tsx scripts/backfill-user-profiles.ts"],
  );
  assert.ok(broken.some(item => item.includes("tsx")));
  assert.ok(broken.some(item => item.includes("jobs-cli.ts")));
  assert.ok(broken.some(item => item.includes("generate:share")));
  assert.ok(broken.some(item => item.includes("guide names pnpm seo:submit:indexnow")));
  assert.ok(broken.some(item => item.includes("guide names pnpm tsx")));
});

test("generate:content generates its client before it runs", () => {
  assertContentScript(pkg.scripts["generate:content"]);
  const bin = join(root, "node_modules", ".bin");
  const env = { ...process.env, CI: "1", PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` };
  delete env.DATABASE_URL;
  delete env.DIRECT_URL;
  const result = spawnSync("sh", ["-c", pkg.scripts["generate:content"]], {
    cwd: root,
    env,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assertStarted(`${result.stdout}\n${result.stderr}`);
});

test("content generation without its client fails the check", () => {
  assert.throws(() => assertContentScript("ts-node scripts/generate-content.ts"));
  assert.throws(() => assertStarted("Unable to compile TypeScript"));
});

test("clean:next removes a build only in the directory it is given", () => {
  const dir = mkdtempSync(join(tmpdir(), "clean-next-"));
  try {
    const repoBuild = existsSync(join(root, ".next"));
    mkdirSync(join(dir, ".next"));
    writeFileSync(join(dir, ".next", "BUILD_ID"), "keep");
    const result = spawnSync("node", ["-e", nodeEval(pkg.scripts["clean:next"])], { cwd: dir, encoding: "utf8" });
    assertCleaned(dir, result.status);
    assert.equal(existsSync(join(root, ".next")), repoBuild);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a cleanup that leaves the build fails the check", () => {
  const dir = mkdtempSync(join(tmpdir(), "clean-next-noop-"));
  try {
    mkdirSync(join(dir, ".next"));
    const result = spawnSync("node", ["-e", "0"], { cwd: dir, encoding: "utf8" });
    assert.throws(() => assertCleaned(dir, result.status));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
