import test from "node:test";
import { strict as assert } from "node:assert";
import { setup } from "./setup.ts";
import { cursorInstallURL, endpoint } from "./config.ts";

const request = (accept: string, method = "GET") => new Request("https://preview.waterloo.app/mcp", {
  method, headers: { accept },
});

test("MCP setup shares the real connector URL and loads no analytics or remote scripts", async () => {
  const response = setup(request("text/html"), true);
  const html = await response.text();
  const nonce = html.match(/<script nonce="([^"]+)">/)?.[1];
  assert.ok(nonce && response.headers.get("content-security-policy")?.includes("nonce-" + nonce));
  assert.ok(html.includes('value="' + endpoint + '"'));
  assert.match(html, /navigator\.clipboard\.writeText/);
  assert.doesNotMatch(html, /<script src|<iframe|<form|posthog/i);
  for (const name of ["Claude", "ChatGPT", "Grok", "Gemini", "Codex", "Claude Code"]) {
    assert.ok(html.includes(name));
  }
});

test("non-browser clients still receive a plain guide without HTML", async () => {
  const response = setup(request("*/*"), true);
  assert.match(response.headers.get("content-type")!, /^text\/plain/);
  const guide = await response.text();
  assert.match(guide, /match_jobs/);
  assert.match(guide, /compare_jobs/);
  assert.ok(guide.includes(endpoint));
  assert.doesNotMatch(guide, /<script/);
  assert.equal((await setup(request("text/html","HEAD"),true).text()), "");
});

test("Claude uses the public directory listing in HTML and plain text", async () => {
  for (const accept of ["text/html", "text/plain"]) {
    const body = await setup(request(accept), true).text();
    assert.ok(body.includes("https://claude.ai/directory/waterloo?ref=waterloo.app"));
    assert.doesNotMatch(body, /add-custom-connector|claude\.ai\/directory\/manage|prefilled connector/);
  }
});

// Source: the homepage Connect Waterloo button's one-click Cursor setup, shared with the For agents page.
test("Cursor's one-click link installs the public read-only connector", () => {
  const url = new URL(cursorInstallURL);
  assert.equal(url.origin + url.pathname, "https://cursor.com/install-mcp");
  assert.equal(url.searchParams.get("name"), "Waterloo");
  assert.deepEqual(JSON.parse(atob(url.searchParams.get("config")!)), { url: endpoint });
});
