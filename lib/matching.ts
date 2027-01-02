import { endpoint } from "./mcp/config.ts";
export const serverURL = endpoint;
export const demoPrompt = "Use Waterloo to find and compare two internships. Link both jobs.";

type Sample = { title: string; company: string; id: string };

// No page URL, login credentials, user data or arbitrary text in the request.
export async function sampleMatches(send = fetch) {
  let id = 0;
  let protocolVersion = "2025-11-25";
  const signal = AbortSignal.timeout(15000);
  async function rpc(method: string, params: object, notify = false) {
    const message = { jsonrpc: "2.0", method, params, id: notify ? undefined : ++id };
    const response = await send(serverURL, {
      method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
      redirect: "manual", cache: "no-store", signal,
      headers: { "Content-Type": "application/json", "Accept": "application/json, text/event-stream",
        "MCP-Protocol-Version": protocolVersion },
      body: JSON.stringify(message),
    });
    if (!response.ok) throw Error("Unavailable");
    if (notify) return;
    const reply = await response.json();
    if (reply.id !== message.id || reply.error || !reply.result || reply.result.isError)
      throw Error("Unexpected response");
    return reply.result;
  }
  const hello = await rpc("initialize", { protocolVersion, capabilities: {},
    clientInfo: { name: "waterloo-setup", version: "1" } });
  if (hello.serverInfo?.name !== "waterloo-matching" || !/^\d{4}-\d{2}-\d{2}$/.test(hello.protocolVersion))
    throw Error("Unexpected server");
  protocolVersion = hello.protocolVersion;
  await rpc("notifications/initialized", {}, true);
  const { tools } = await rpc("tools/list", {});
  if (!Array.isArray(tools) || tools.length !== 2 || !["compare_jobs", "match_jobs"].every(
    name => tools.some(tool => tool.name === name && tool.annotations?.readOnlyHint === true)
  )) throw Error("Unexpected tools");
  const result = await rpc("tools/call", { name: "match_jobs", arguments: { type: "INTERNSHIP", limit: 2 } });
  const rows: Sample[] = result.structuredContent?.jobs;
  if (!Array.isArray(rows) || rows.length > 2 || !rows.every(r => typeof r.title === "string" &&
    typeof r.company === "string" && typeof r.id === "string" && /^[a-zA-Z0-9_-]{3,96}$/.test(r.id)))
    throw Error("Invalid listings");
  if (rows.length === 2) {
    const ids = rows.map(row => row.id);
    if (ids[0] === ids[1]) throw Error("Duplicate IDs");
    const pair = await rpc("tools/call", { name: "compare_jobs", arguments: { ids } });
    const jobs = pair.structuredContent?.jobs;
    if (!Array.isArray(jobs) || jobs.length !== 2 || !jobs.every((j, i) => j.id === ids[i]) ||
      !Array.isArray(pair.structuredContent.shared) || !Array.isArray(pair.structuredContent.differing))
      throw Error("Invalid comparison");
  }
  return rows.map(({ id, title, company }) => ({ id, title, company }));
}
