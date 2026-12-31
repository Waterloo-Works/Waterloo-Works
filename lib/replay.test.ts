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

// Safety requirement: an unpublished listing stays out of session replay, the pages in-app navigation fetches included.
test("fetching a page that lists or edits an unpublished job loses both bodies", () => {
  for (const path of ["/my-jobs?_rsc=1", "/admin?_rsc=1", "/jobs/ck1/edit?_rsc=1", "/my-jobs", "/admin/", "/my-jobs/?_rsc=1", "/jobs/ck1/edit/?_rsc=1", "/api/jobs/submit/"]) {
    const masked = maskJobRequests(exchange("https://waterloo.app" + path));
    assert.deepEqual([masked.requestBody, masked.responseBody], [undefined, undefined], path);
  }
  assert.equal(maskJobRequests(exchange("https://waterloo.app/jobs/ck1?_rsc=1")).responseBody, '{"ok":true}');
  for (const path of ["/admin/archived?_rsc=1", "/bookmarks?_rsc=1", "/job-search?tab=saved&_rsc=1"]) {
    const masked = maskJobRequests(exchange("https://waterloo.app" + path));
    assert.deepEqual([masked.requestBody, masked.responseBody], [undefined, undefined], path);
  }
  const post = { ...exchange("https://waterloo.app/companies/mecka/jobs/ck1"), method: "POST" };
  assert.equal(maskJobRequests(post).requestBody, undefined);
  assert.equal(maskJobRequests(exchange("https://waterloo.app/job-search?q=engineer")).responseBody, '{"ok":true}');
  assert.equal(maskJobRequests(exchange("/job-search?tab=%73aved")).requestBody, undefined);
  assert.equal(maskJobRequests(exchange("/job-search?tab=saved&tab=search")).requestBody, undefined);
  assert.equal(maskJobRequests(exchange("/job-search?tab=search&tab=saved")).responseBody, '{"ok":true}');
  assert.equal(maskJobRequests(exchange("https://waterloo.app/job-search?tab=saved%20jobs")).responseBody, '{"ok":true}');
});

// Profile privacy audit: replay may capture navigation and upload bodies as well as the visible profile.
test("profile pages and nested profile routes lose both bodies, without masking unrelated paths", () => {
  for (const path of ["/profile?_rsc=1", "/profile/edit/", "/api/profile", "/api/profile/resume/", "/api/profile/resume/employer"]) {
    const masked = maskJobRequests(exchange("https://waterloo.app" + path));
    assert.deepEqual([masked.requestBody, masked.responseBody], [undefined, undefined], path);
  }
  assert.equal(maskJobRequests(exchange("https://waterloo.app/profiles")).responseBody, '{"ok":true}');
});
