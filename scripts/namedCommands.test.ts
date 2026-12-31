import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  scripts: Record<string, string>;
};

const removed = [
  "jobs",
  "seo:verify",
  "seo:submit:indexnow",
  "seo:submit:indexnow:db",
  "seo:submit:bing",
  "seo:submit:all",
  "seo:urls:print",
  "seo:urls:raw",
  "seo:urls:export",
  "seo:urls:indexnow",
];

function pnpmArgs(args: string[]) {
  const onPath = spawnSync("pnpm", ["--version"], { encoding: "utf8" });
  return onPath.status === 0 ? ["pnpm", args] as const : ["corepack", ["pnpm", ...args]] as const;
}

function runPnpm(args: string[]) {
  const [cmd, rest] = pnpmArgs(args);
  return spawnSync(cmd, rest, { cwd: root, encoding: "utf8", env: { ...process.env, CI: "1" } });
}

test("removed commands are missing scripts, not a missing runner", () => {
  for (const name of removed) {
    assert.equal(pkg.scripts[name], undefined, name);
    const result = runPnpm(["run", name]);
    assert.notEqual(result.status, 0, name);
    const text = `${result.stdout}\n${result.stderr}`;
    assert.match(text, /Missing script/i, text);
    assert.doesNotMatch(text, /tsx/i);
  }
});

test("the jobs guide is gone", () => {
  assert.equal(existsSync(new URL("./README.md", import.meta.url)), false);
});

test("every remaining package script starts an installed runner", () => {
  for (const [name, script] of Object.entries(pkg.scripts)) {
    assert.equal(/\btsx\b/.test(script), false, name);
    for (const part of script.split("&&")) {
      const token = part.trim().split(/\s+/)[0];
      assert.ok(token, name);
      if (token === "node" || token === "npx" || token === "pnpm") {
        const started = token === "pnpm"
          ? runPnpm(["--version"])
          : spawnSync(token, token === "node" ? ["-e", "process.stdout.write('started')"] : ["--version"], {
              encoding: "utf8",
            });
        assert.equal(started.status, 0, `${name} runner ${token} did not start: ${started.stderr}`);
        continue;
      }
      const bin = fileURLToPath(new URL(`../node_modules/.bin/${token}`, import.meta.url));
      assert.equal(existsSync(bin), true, `${name} runner ${token} is not installed`);
      const started = spawnSync(bin, ["--version"], { encoding: "utf8" });
      assert.equal(started.status, 0, `${token} did not start: ${started.stderr}`);
      assert.match(started.stdout + started.stderr, /\d/);
    }
  }
});

test("clean:next starts and finishes", () => {
  const result = runPnpm(["run", "clean:next"]);
  assert.equal(result.status, 0, result.stderr);
});
