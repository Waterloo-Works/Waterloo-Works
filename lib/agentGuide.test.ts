import { strict as assert } from "node:assert";
import test from "node:test";
import { agentMarkdown, wantsMarkdown, guideResponse } from "./agentGuide.ts";

const request = (accept: string, path = "", extra: Record<string,string> = {}) =>
  new Request("https://example.org/agents" + path, { headers: { accept, ...extra } });

test("curl and Markdown clients get a readable guide", () => {
  for (const accept of ["*/*", "text/plain", "text/markdown", "text/markdown, text/html;q=0.8"]) {
    assert.equal(wantsMarkdown(request(accept)), true);
  }
  assert.ok(wantsMarkdown(request("text/html", "?format=markdown")));
  assert.equal(wantsMarkdown(request("*/*", "?format=html")), false);
});

test("normal browsers, Next navigation and server actions stay in the app", () => {
  for (const accept of ["text/html,application/xhtml+xml,*/*;q=0.8", "text/html,text/markdown;q=0.5",
    "text/markdown;q=0,*/*", "text/x-component", "application/json"]) {
    assert.equal(wantsMarkdown(request(accept)), false);
  }
  assert.equal(wantsMarkdown(request("*/*", "?_rsc=123")), false);
  assert.equal(wantsMarkdown(request("*/*", "", {"sec-fetch-dest": "empty"})), false);
  assert.equal(wantsMarkdown(request("text/markdown", "", {"sec-fetch-dest": "empty"})), true);
  assert.equal(wantsMarkdown(request("text/x-component", "?format=md")), false);
  assert.equal(wantsMarkdown(request("*/*", "", {rsc: "1"})), false);
  assert.equal(wantsMarkdown(new Request("https://example.org/agents", {method: "POST"})), false);
});

test("Markdown never reflects request details, auth values or HTML", async () => {
  const res = guideResponse(request("*/*", "?q=personalized", {cookie: "test=personalized"}));
  assert.equal(res.headers.get("content-type"), "text/markdown; charset=utf-8");
  assert.match(res.headers.get("vary")!, /Accept/);
  assert.equal(res.headers.has("set-cookie"), false);
  const text = await res.text();
  assert.equal(text, agentMarkdown());
  assert.match(text, /^# Waterloo.app/);
  assert.match(text, /match_jobs/);
  assert.doesNotMatch(text, /<html|<script|ww_submit_|personalized/);
  assert.equal(await guideResponse(new Request("https://example.org/agents", {method:"HEAD"})).text(), "");
});
