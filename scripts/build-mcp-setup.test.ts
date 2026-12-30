import test from "node:test";
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { claudeDirectoryURL, endpoint, headers } from "../lib/mcp/config.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

// A name setup.ts imports but the generated config.ts lacks fails only where the Worker loads the copy.
test("the staged Worker setup module loads with every config export it imports", async (t) => {
  const stage = mkdtempSync(join(tmpdir(), "mcp-setup-"));
  t.after(() => rmSync(stage, { recursive: true, force: true }));
  execFileSync(process.execPath, ["scripts/build-mcp-setup.ts", stage], { cwd: root });
  // The Worker's own http.ts supplies endpoint and headers; the live values stand in for it.
  writeFileSync(join(stage, "http.ts"), [
    "export const endpoint = " + JSON.stringify(endpoint) + ";",
    "export const headers = " + JSON.stringify(headers) + ";",
  ].join("\n"));

  const { setup } = await import(pathToFileURL(join(stage, "setup.ts")).href);
  const html = await setup(new Request("https://mcp.waterloo.app/", { headers: { accept: "text/html" } }), true).text();
  assert.ok(html.includes('href="' + claudeDirectoryURL + '"'));
});
