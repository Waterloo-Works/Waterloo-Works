import "server-only";
import { importJobWith, type Admit } from "./importJob.ts";
import type { Get } from "./publicFetch.ts";

// One function for the isolate's life, so the egress proof is made once.
const get: Get = (url, init) => fetch(url, init);

// The only entry point for application code: it fetches only from a deployed Cloudflare Worker.
export function importJob(link: unknown, admit: Admit) {
  return importJobWith(link, {
    get,
    admit,
    userAgent: globalThis.navigator?.userAgent,
    capability: process.env.JOB_IMPORT_EGRESS,
  });
}
