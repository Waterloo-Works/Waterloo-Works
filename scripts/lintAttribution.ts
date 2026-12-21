import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
// The character class keeps the pattern from matching its own source.
const result = spawnSync(
  "git",
  ["grep", "--untracked", "-IniwE", "-e", "by[[:blank:]]+[c]lawd", "--", "."],
  { cwd: repositoryRoot, stdio: "inherit" },
);

if (result.status === 0) {
  console.error("Remove the disallowed attribution from the files listed above.");
  process.exitCode = 1;
} else if (result.status !== 1 || result.error) {
  console.error("Could not check repository files for disallowed attribution.", result.error ?? "");
  process.exitCode = 2;
}
