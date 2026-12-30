import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./build-preview.sh", import.meta.url));
const sha = "0123456789abcdef0123456789abcdef01234567";

// Stub pnpm and node record the release each build step would see, so the
// script runs end to end without installing or building anything.
function run(env: Record<string, string>, withGit: boolean) {
  const dir = mkdtempSync(join(tmpdir(), "build-preview-"));
  try {
    const bin = join(dir, "bin");
    mkdirSync(bin);
    for (const tool of ["pnpm", "node"]) {
      writeFileSync(join(bin, tool), `#!/usr/bin/env bash\necho "${tool} release=\${WATERLOO_RELEASE:-}" >> seen\n`);
      chmodSync(join(bin, tool), 0o755);
    }
    const base = { PATH: `${bin}:/usr/bin:/bin`, HOME: dir, NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" };
    let head = "";
    if (withGit) {
      const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, env: base, encoding: "utf8" }).trim();
      git("init", "-q");
      git("-c", "user.name=test", "-c", "user.email=test@example.com", "commit", "-q", "--allow-empty", "-m", "test");
      head = git("rev-parse", "HEAD");
    }
    const result = spawnSync("bash", [script], { cwd: dir, env: { ...base, ...env }, encoding: "utf8" });
    const seen = result.status === 0 ? readFileSync(join(dir, "seen"), "utf8") : "";
    return { status: result.status, stderr: result.stderr, seen, head };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a branch name in WORKERS_CI_COMMIT_SHA gives way to the checkout's commit", () => {
  const { status, seen, head } = run({ WORKERS_CI_COMMIT_SHA: "preview" }, true);
  assert.equal(status, 0);
  assert.equal(seen, `pnpm release=${head}\nnode release=${head}\n`);
});

test("a push build's commit SHA is left for next.config.ts to read", () => {
  const { status, seen } = run({ WORKERS_CI_COMMIT_SHA: sha }, true);
  assert.equal(status, 0);
  assert.equal(seen, "pnpm release=\nnode release=\n");
});

test("a release set by the caller is kept", () => {
  const { status, seen } = run({ WORKERS_CI_COMMIT_SHA: "preview", WATERLOO_RELEASE: "chosen" }, true);
  assert.equal(status, 0);
  assert.equal(seen, "pnpm release=chosen\nnode release=chosen\n");
});

test("without a git checkout the build warns and still runs", () => {
  const { status, seen, stderr } = run({ WORKERS_CI_COMMIT_SHA: "preview" }, false);
  assert.equal(status, 0);
  assert.equal(seen, "pnpm release=\nnode release=\n");
  assert.match(stderr, /no commit SHA available; assets carry dpl=preview/);
});

test("the build stops when the anon key is missing", () => {
  const { status, stderr } = run({ WORKERS_CI_COMMIT_SHA: sha, NEXT_PUBLIC_SUPABASE_ANON_KEY: "" }, true);
  assert.equal(status, 1);
  assert.match(stderr, /NEXT_PUBLIC_SUPABASE_ANON_KEY is not set/);
});
