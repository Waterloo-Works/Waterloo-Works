import { CLOSURE_EVIDENCE } from "./archiveConversion.ts";
import { closureTarget, type ClosureTarget, type Verdict } from "./closureCheck.ts";
import { archiveClosure, clearClosure, dismissClosure, hasActiveClosure, type ListingVersion, type Query } from "./closureStore.ts";

// `reopened` keeps the row on screen with its message. Refreshing would drop it, as if the job had been archived.
export type ReviewResult = { success: true } | { success: false; error: string; reopened?: true };

const changed: ReviewResult = { success: false, error: "This listing changed. Reload it." };

export function refuseReview(actor: { preview: boolean; signedIn: boolean; isAdmin: boolean }): ReviewResult | undefined {
  if (actor.preview) return { success: false, error: "Job changes are disabled on preview." };
  if (!actor.signedIn || !actor.isAdmin) return { success: false, error: "Only admins can review closed jobs." };
}

export function listingVersion(jobId: unknown, revision: unknown, sourceUrl: unknown): ListingVersion | undefined {
  if (typeof jobId !== "string" || !jobId || jobId.length > 255) return;
  if (typeof revision !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(revision) || Number.isNaN(Date.parse(revision))) return;
  if (typeof sourceUrl !== "string" || !sourceUrl || sourceUrl.length > 2000) return;
  return { jobId, revision, sourceUrl };
}

export async function archiveReviewed(query: Query, listing: ListingVersion | undefined,
  check: (target: ClosureTarget) => Promise<Verdict>, clock = () => new Date()): Promise<ReviewResult> {
  const target = listing && closureTarget(listing.sourceUrl);
  if (!target || !await hasActiveClosure(query, listing)) return changed;
  const verdict = await check(target);
  if (verdict === "open") {
    await clearClosure(query, listing);
    return { success: false, error: "This job is open again, so it stays up.", reopened: true };
  }
  if (verdict !== "closed") return { success: false, error: "Ashby didn't confirm this job is closed. Try again later." };
  return await archiveClosure(query, listing, CLOSURE_EVIDENCE, clock()) ? { success: true } : changed;
}

export async function dismissReviewed(query: Query, listing: ListingVersion | undefined, now = new Date()): Promise<ReviewResult> {
  return listing && await dismissClosure(query, listing, now.toISOString()) ? { success: true } : changed;
}
