import { MissingHyperdriveBindingError, readHyperdriveConnectionString } from "../db/hyperdrive.ts";
import { production } from "../postings/links.ts";
import type { Get } from "../postings/publicFetch.ts";
import { runClosureCheck, type ClosureRun } from "./closureRun.ts";
import type { Query } from "./closureStore.ts";

export type Connect = (connectionString: string) => Promise<{ query: Query; close: () => Promise<void> }>;

// Both sites share one database, so preview is refused here even if a schedule or the switch ever reaches it.
export function closureCheckAllowed(env: Record<string, unknown>) {
  return env.NEXT_PUBLIC_IS_PREVIEW !== "1" && env.NEXT_PUBLIC_APP_URL === production
    && env.ASHBY_CLOSURE_CHECK_ENABLED === "1";
}

export async function scheduledClosureCheck(env: Record<string, unknown>, scheduledTime: number, connect: Connect,
  get: Get = (url, init) => fetch(url, init)): Promise<ClosureRun> {
  if (!closureCheckAllowed(env)) return { ran: false };
  const connectionString = readHyperdriveConnectionString(env);
  if (!connectionString) throw new MissingHyperdriveBindingError();
  const database = await connect(connectionString);
  try {
    const run = await runClosureCheck({
      query: database.query, get, date: new Date(scheduledTime).toISOString().slice(0, 10),
    });
    console.log("Ashby closure check", JSON.stringify(run));
    return run;
  } finally {
    await database.close();
  }
}
