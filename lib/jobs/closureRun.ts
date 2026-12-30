import { randomUUID } from "node:crypto";
import type { Get } from "../postings/publicFetch.ts";
import { checkClosure, closureTarget, type Boards } from "./closureCheck.ts";
import { approvedListings, claimRun, clearClosure, finishRun, flagClosure, type Query, type RunCounts } from "./closureStore.ts";

export const closureReason = "Job not found";

// A Worker holds six connections at once: four checks and the database stay under it. Cloudflare stops a daily
// schedule after 15 minutes, and a check started at the last moment makes four requests of eight seconds at most,
// so a run ends before its lease does.
export const runLimits = { jobs: 200, atOnce: 4, startWithin: 10 * 60_000, lease: 15 * 60_000 };

export type ClosureRun = { ran: false } | { ran: true; counts: RunCounts };

export async function runClosureCheck({ query, get, date, clock = Date.now, limits = runLimits }: {
  query: Query; get: Get; date: string; clock?: () => number; limits?: typeof runLimits;
}): Promise<ClosureRun> {
  const started = clock(), token = randomUUID();
  const now = () => new Date(clock()).toISOString();
  const claimed = await claimRun(query, {
    date, token, now: now(), leaseUntil: new Date(started + limits.lease).toISOString(),
  });
  if (!claimed) return { ran: false };

  const listings = (await approvedListings(query)).flatMap(listing => {
    const target = closureTarget(listing.sourceUrl);
    return target ? [{ ...listing, target }] : [];
  }).sort((a, b) => a.jobId < b.jobId ? -1 : 1);
  // Start after the last job the previous run reached, so a full day's limit never leaves the same jobs unread.
  const next = listings.findIndex(listing => listing.jobId > claimed.cursor);
  const queue = [...listings.slice(Math.max(next, 0)), ...listings.slice(0, Math.max(next, 0))].slice(0, limits.jobs);

  const boards: Boards = new Map();
  const counts: RunCounts = { open: 0, closed: 0, uncertain: 0 };
  let cursor = claimed.cursor;
  async function work() {
    while (queue.length && clock() - started < limits.startWithin) {
      const listing = queue.shift()!;
      cursor = listing.jobId;
      const verdict = await checkClosure(listing.target, { get, boards });
      counts[verdict]++;
      if (verdict === "closed") await flagClosure(query, listing, closureReason, now());
      if (verdict === "open") await clearClosure(query, listing);
    }
  }
  try {
    await Promise.all(Array.from({ length: limits.atOnce }, work));
  } catch (error) {
    queue.length = 0;
    throw error;
  }
  await finishRun(query, { token, now: now(), cursor, counts });
  return { ran: true, counts };
}
