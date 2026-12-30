// Produce the matching Worker's two setup modules with the same artwork as the web preview.
// The Worker supplies the live endpoint and headers from its existing http.ts.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { claudeDirectoryURL } from "../lib/mcp/config.ts";

const output = process.argv[2];
if (!output) throw new Error("Supply a staging directory for the matching Worker modules");
mkdirSync(output, { recursive: true });
const svg = readFileSync("public/illustrations/search.svg", "base64");
copyFileSync("lib/mcp/setup.ts", join(output, "setup.ts"));
writeFileSync(join(output, "config.ts"), [
  'export { endpoint, headers } from "./http.ts";',
  'export const site = "https://waterloo.app";',
  'export const art = "data:image/svg+xml;base64,' + svg + '";',
  "export const claudeDirectoryURL = " + JSON.stringify(claudeDirectoryURL) + ";",
  "",
].join("\n"));
