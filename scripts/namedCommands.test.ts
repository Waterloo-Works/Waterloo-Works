import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

type Scripts = Record<string, string>;

function isFileArg(arg: string): boolean {
  return !arg.startsWith("-") && arg.includes("/") && arg.includes(".");
}

function commandProblems(scripts: Scripts, hasFile: (path: string) => boolean, bins: Set<string>, guides: string[]): string[] {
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
      if (!named.has(command)) problems.push(`guide names pnpm ${command}`);
    }
  }
  return problems;
}

function contentProblems(script: string | undefined): string[] {
  const generate = script?.indexOf("prisma generate") ?? -1;
  const run = script?.indexOf("ts-node scripts/generate-content.ts") ?? -1;
  return generate >= 0 && run > generate ? [] : ["generate:content does not generate its client before it runs"];
}

function cleanProblems(dir: string, script: string): string[] {
  const match = /^node -e (?:"([^"]*)"|'([^']*)')$/.exec(script);
  if (!match) return ["clean:next left the build"];
  const result = spawnSync("node", ["-e", match[1] ?? match[2]], { cwd: dir, encoding: "utf8" });
  return result.status === 0 && !existsSync(join(dir, ".next")) ? [] : ["clean:next left the build"];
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

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { scripts: Scripts };
const bins = new Set(readdirSync(join(root, "node_modules", ".bin")));
const guidePath = join(root, "scripts", "README.md");
const guides = existsSync(guidePath) ? [readFileSync(guidePath, "utf8")] : [];

test("package scripts and the jobs guide name installed runners and files", () => {
  assert.deepEqual(commandProblems(pkg.scripts, hasProjectFile, bins, guides), []);
});

test("the same command check fails on a broken manifest", () => {
  const problems = commandProblems(
    { jobs: "tsx scripts/jobs-cli.ts", build: "pnpm run generate:share" },
    () => false,
    new Set(["ts-node"]),
    ["pnpm seo:submit:indexnow"],
  );
  assert.ok(problems.includes("jobs runs tsx, which is not installed"));
  assert.ok(problems.includes("jobs names missing scripts/jobs-cli.ts"));
  assert.ok(problems.includes("build calls missing generate:share"));
  assert.ok(problems.includes("guide names pnpm seo:submit:indexnow"));
});

test("generate:content generates its client before it runs", () => {
  assert.deepEqual(contentProblems(pkg.scripts["generate:content"]), []);
});

test("the same content check fails when the command skips its client", () => {
  assert.deepEqual(contentProblems("ts-node scripts/generate-content.ts"), [
    "generate:content does not generate its client before it runs",
  ]);
});

test("clean:next removes a build only in the directory it is given", () => {
  const dir = mkdtempSync(join(tmpdir(), "clean-next-"));
  try {
    const repoBuild = existsSync(join(root, ".next"));
    mkdirSync(join(dir, ".next"));
    writeFileSync(join(dir, ".next", "BUILD_ID"), "keep");
    assert.deepEqual(cleanProblems(dir, pkg.scripts["clean:next"]), []);
    assert.equal(existsSync(join(root, ".next")), repoBuild);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the same cleanup check fails when the command leaves the build", () => {
  const dir = mkdtempSync(join(tmpdir(), "clean-next-noop-"));
  try {
    mkdirSync(join(dir, ".next"));
    assert.deepEqual(cleanProblems(dir, 'node -e "0"'), ["clean:next left the build"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
