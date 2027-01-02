import { test } from "node:test";
import assert from "node:assert/strict";
import { sampleMatches, serverURL } from "./matching.ts";

test("test button sends only fixed public inputs without browser state", async () => {
  const calls: string[] = [];
  assert.equal(serverURL, "https://mcp.waterloo.app");
  const jobs = [{ id:"rev-123",title:"Intern",company:"Sample",email:"hidden" }, {id:"rev-456",title:"Intern 2",company:"Sample",email:"hidden"}];
  const rows = await sampleMatches(async (url, init) => {
    assert.equal(url, serverURL);
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.referrerPolicy, "no-referrer");
    assert.equal(init?.redirect, "manual");
    const r = JSON.parse(String(init?.body));
    calls.push(r.method);
    if (r.method === "notifications/initialized") return new Response(null, { status:202 });
    if (r.method === "tools/call") assert.deepEqual(r.params, calls.length === 4 ?
      {name:"match_jobs",arguments:{type:"INTERNSHIP",limit:2}} :
      {name:"compare_jobs",arguments:{ids:["rev-123","rev-456"]}});
    const result = r.method === "initialize" ? { protocolVersion:"2025-11-25",serverInfo:{name:"waterloo-matching"} } :
      r.method === "tools/list" ? {tools:["match_jobs","compare_jobs"].map(name=>({name,annotations:{readOnlyHint:true}}))} :
      { structuredContent:{jobs,shared:["company"],differing:["title"]} };
    return Response.json({ id:r.id,result });
  });
  assert.deepEqual(calls,["initialize","notifications/initialized","tools/list","tools/call","tools/call"]);
  assert.deepEqual(rows,[{id:"rev-123",title:"Intern",company:"Sample"},{id:"rev-456",title:"Intern 2",company:"Sample"}]);
});

import { listingLink, referred } from "./referral.ts";
test("one constant referral preserves application routing and existing attribution", () => {
  const examples = [
    ["https://ramp.com/", "https://ramp.com/?ref=waterloo.app"],
    ["https://example.org/jobs?a=A%20B&jobId=52#apply", "https://example.org/jobs?a=A%20B&jobId=52&ref=waterloo.app#apply"],
    ["https://example.org/path#top", "https://example.org/path?ref=waterloo.app#top"],
    ["https://example.org/?ref=other", "https://example.org/?ref=other&utm_source=waterloo.app"],
  ];
  for (const [original, expected] of examples) {
    assert.equal(referred(original), expected);
    assert.equal(referred(expected), expected);
  }
  for (const raw of ["mailto:test@example.invalid", "/login", "https://mcp.waterloo.app", "https://auth.waterloo.app/callback",
    "https://example.org/?X-Amz-Signature=test", "https://example.org/?token=test", "https://example.org/?ref=a&utm_source=b"])
    assert.equal(referred(raw), raw);
  assert.equal(listingLink("a&b"), "/job-search?selected=a%26b&ref=waterloo.app");
});
