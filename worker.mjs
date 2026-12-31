// Next removes RSC and _rsc before our middleware runs. Preserve the requested
// representation so a router refresh with Accept: */* never gets a text guide.
import worker from "./.open-next/worker.js";
import actions from "./.open-next/server-functions/default/.next/server/server-reference-manifest.json";
import { withStoredActions } from "./lib/releaseActions.ts";
import { withStoredFiles } from "./lib/releaseFiles.ts";
export * from "./.open-next/worker.js";

async function connect(connectionString) {
  const { default: { Pool } } = await import("pg");
  // Checks run side by side and pg allows a client one query at a time, so a pool of one queues them.
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10_000, query_timeout: 20_000 });
  // pg reports a dropped idle connection as an event, and one with no listener would end the run mid-check.
  // The next query opens another.
  pool.on("error", () => {});
  return {
    query: async (text, values) => (await pool.query(text, values)).rows,
    close: () => pool.end(),
  };
}

export default {
  // Only a Cloudflare Cron Trigger calls this; no web address does. README, "Closed job checks", covers the
  // switch, the schedule and turning it off. The import waits for that call, so page requests never load it.
  async scheduled(controller, env) {
    const { scheduledClosureCheck } = await import("./lib/jobs/closureSchedule.ts");
    await scheduledClosureCheck(env, controller.scheduledTime, connect);
  },
  fetch(request, env, ctx) {
    if (request.method === "GET" && request.headers.get("rsc") === "1") {
      const pathname = new URL(request.url).pathname.replace(/\/$/, "");
      if (pathname === "/agents" || pathname === "/post-job" || pathname === "/draft-job") {
        const headers = new Headers(request.headers);
        headers.set("accept", "text/x-component");
        request = new Request(request, { headers });
      }
    }
    return withStoredFiles(request, env.RELEASE_FILES, () =>
      withStoredActions(request, env.RELEASE_FILES, actions, (request) => worker.fetch(request, env, ctx)));
  },
};
