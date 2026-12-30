// Intent (approved fill-form plan): sensitive form inputs and responses are masked. A PostHog project can
// switch network recording on, so no job request or response body may reach it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { maskJobRequests } from "./replay.ts";

const exchange = (name: string) => ({ name, requestBody: '{"url":"https://jobs.example.org/1"}', responseBody: '{"ok":true}' }) as Parameters<typeof maskJobRequests>[0];

test("reading and submitting a job lose both bodies, and other requests keep theirs", () => {
  for (const path of ["/api/jobs/import", "/api/jobs/submit"]) {
    const masked = maskJobRequests(exchange("https://waterloo.app" + path));
    assert.deepEqual([masked.requestBody, masked.responseBody], [undefined, undefined], path);
  }
  assert.equal(maskJobRequests(exchange("https://waterloo.app/api/jobs?limit=5")).responseBody, '{"ok":true}');
});
