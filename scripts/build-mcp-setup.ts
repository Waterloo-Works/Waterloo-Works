// Stage the preview by default, or just the shared component for the local matching Worker.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const output = process.argv[2];
if (!output) throw new Error("Supply a staging directory for the matching Worker modules");
const matching = process.argv[3] === "--matching";
if (!matching && existsSync(join(output, "worker.ts"))) {
  throw new Error("Use --matching to update only the shared setup in the local Worker");
}
mkdirSync(output, { recursive: true });
copyFileSync("lib/mcp/providerSetup.ts", join(output, "providerSetup.ts"));
// The live Worker owns its shell and HTTP handler. Never overwrite them with the preview.
if (matching) process.exit(0);
const svg = readFileSync("public/illustrations/search.svg", "base64");
copyFileSync("lib/mcp/setup.ts", join(output, "setup.ts"));
writeFileSync(join(output, "config.ts"), [
  'export { endpoint, headers } from "./http.ts";',
  'export const site = "https://waterloo.app";',
  'export const art = "data:image/svg+xml;base64,' + svg + '";',
  "",
].join("\n"));
