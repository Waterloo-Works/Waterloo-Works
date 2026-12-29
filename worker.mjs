// Next removes RSC and _rsc before our middleware runs. Preserve the requested
// representation so a router refresh with Accept: */* never gets a text guide.
import worker from "./.open-next/worker.js";
export * from "./.open-next/worker.js";

export default {
  fetch(request, env, ctx) {
    if (request.method === "GET" && request.headers.get("rsc") === "1") {
      const pathname = new URL(request.url).pathname.replace(/\/$/, "");
      if (pathname === "/agents" || pathname === "/post-job" || pathname === "/draft-job") {
        const headers = new Headers(request.headers);
        headers.set("accept", "text/x-component");
        request = new Request(request, { headers });
      }
    }
    return worker.fetch(request, env, ctx);
  },
};
