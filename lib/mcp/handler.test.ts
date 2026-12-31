import assert from "node:assert/strict";
import { test } from "node:test";
import { createWaterlooMcp } from "./handler.ts";
import { parseJobShortlist } from "./jobLinks.ts";
import type { SaveFeedback } from "../feedback/intake.ts";

const base = "https://waterloo.example";
const endpoint = `${base}/api/mcp`;
const listing = {
  id: "job-1",
  position: "Software Intern",
  company: "Example",
  location: "Toronto",
  employmentType: "INTERNSHIP" as const,
  salaryMin: null,
  salaryMax: null,
  tags: [],
  createdAt: new Date("2026-01-01"),
  postedBy: "internal-user-id",
  notes: "Public listing notes.",
};

const catalog = {
  searchJobs: async ({ employmentType }: { employmentType?: string }) => employmentType === "INTERNSHIP" ? [listing, { ...listing, id: "job-2" }] : [],
  getJob: async (id: string) => id === listing.id ? listing : null,
  getAvailableJobIds: async (ids: string[]) => ids.filter(id => id === listing.id || id === "job-2"),
};
const saved: Parameters<SaveFeedback>[0][] = [];
const handle = createWaterlooMcp(base, catalog, async note => { saved.push(note); });

function modernRequest(method: string, params: Record<string, unknown> = {}) {
  const headers: Record<string, string> = {
    accept: "application/json, text/event-stream",
    "content-type": "application/json",
    "mcp-protocol-version": "2026-07-28",
    "mcp-method": method,
  };
  if (typeof params.name === "string") headers["mcp-name"] = params.name;
  return new Request(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "waterloo-test", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
}

test("lists the three read-only job tools and the feedback tool over the current MCP protocol", async () => {
  const response = await handle(modernRequest("tools/list"));
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  const readOnly = Object.fromEntries(body.result.tools.map(
    (tool: { name: string; annotations: { readOnlyHint: boolean } }) => [tool.name, tool.annotations.readOnlyHint],
  ));
  assert.deepEqual(readOnly, {
    search_jobs: true, get_job: true, create_shortlist_link: true, submit_feedback: false,
  });
  const feedback = body.result.tools.find((tool: { name: string }) => tool.name === "submit_feedback");
  assert.equal(feedback.inputSchema.properties.message.minLength, 1);
  assert.equal(feedback.inputSchema.properties.message.maxLength, 2000);
});

test("accepts the legacy MCP Streamable HTTP initialization handshake", async () => {
  const response = await handle(new Request(endpoint, {
    method: "POST",
    headers: { accept: "application/json, text/event-stream", "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "legacy-test", version: "1" } },
    }),
  }));
  assert.equal(response.status, 200);
  assert.match(await response.text(), /waterloo-jobs/);
});

test("paginates public search results without leaking database-only fields", async () => {
  const response = await handle(modernRequest("tools/call", {
    name: "search_jobs", arguments: { employmentType: "INTERNSHIP", limit: 1 },
  }));
  const { result } = await response.json();
  assert.equal(result.structuredContent.nextOffset, 1);
  assert.equal(result.structuredContent.jobs.length, 1);
  const [job] = result.structuredContent.jobs;
  assert.equal(job.url, `${base}/job-search?selected=job-1`);
  assert.equal("postedBy" in job, false);
  assert.equal("notes" in job, false);
});

test("returns details for an available job and a safe message for a missing job", async () => {
  const detail = await handle(modernRequest("tools/call", { name: "get_job", arguments: { jobId: "job-1" } }));
  const missing = await handle(modernRequest("tools/call", { name: "get_job", arguments: { jobId: "unavailable" } }));
  assert.equal((await detail.json()).result.structuredContent.notes, listing.notes);
  assert.equal((await missing.json()).result.isError, true);
});

test("creates a shortlist in the requested order using available IDs only", async () => {
  const response = await handle(modernRequest("tools/call", {
    name: "create_shortlist_link", arguments: { jobIds: ["job-2", "unavailable", "job-1", "job-2"] },
  }));
  const { result } = await response.json();
  const shortlist = new URL(result.structuredContent.url);
  assert.equal(shortlist.origin, base);
  assert.deepEqual(parseJobShortlist(shortlist.searchParams.get("shortlist")), ["job-2", "job-1"]);
  assert.equal(result.structuredContent.unavailableCount, 1);
});

test("rejects disallowed origins, oversized requests and out-of-range inputs", async () => {
  const crossOrigin = modernRequest("tools/list");
  crossOrigin.headers.set("origin", "https://other.example");
  assert.equal((await handle(crossOrigin)).status, 403);

  const largeBody = new Request(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify("x".repeat(33 * 1024)),
  });
  assert.equal((await handle(largeBody)).status, 413);

  const response = await handle(modernRequest("tools/call", { name: "search_jobs", arguments: { limit: 21 } }));
  const body = await response.json();
  assert.ok(body.error || body.result.isError);
});

test("submit_feedback saves the trimmed note as MCP feedback", async () => {
  saved.length = 0;
  const response = await handle(modernRequest("tools/call", {
    name: "submit_feedback", arguments: { message: "  No robotics co-op roles in Montreal yet.  " },
  }));
  const { result } = await response.json();
  assert.deepEqual(result.structuredContent, { received: true });
  assert.deepEqual(saved, [{ message: "No robotics co-op roles in Montreal yet.", source: "mcp", userId: null }]);
});

test("submit_feedback refuses blank, overlong and unexpected input without saving", async () => {
  saved.length = 0;
  for (const args of [{ message: "   " }, { message: "x".repeat(2001) }, { message: "Hi", email: "a@example.com" }]) {
    const body = await (await handle(modernRequest("tools/call", { name: "submit_feedback", arguments: args }))).json();
    assert.ok(body.error || body.result.isError, JSON.stringify(args));
  }
  assert.deepEqual(saved, []);
});

test("submit_feedback reports a failed save as a tool error", async () => {
  const failing = createWaterlooMcp(base, catalog, async () => { throw new Error('relation "Feedback" does not exist'); });
  const body = await (await failing(modernRequest("tools/call", {
    name: "submit_feedback", arguments: { message: "Please add Waterloo Region startups." },
  }))).json();
  assert.equal(body.result.isError, true);
  assert.equal(body.result.content[0].text, "Feedback could not be sent right now. Please try again later.");
});
