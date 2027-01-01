"use server";

import { unconfirmed } from "@/lib/jobs/unconfirmed";
import { revalidatePath } from "next/cache";
import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";
import { closureQuery } from "@/lib/jobs/closureAdmin";
import { checkClosure } from "@/lib/jobs/closureCheck";
import { archiveReviewed, dismissReviewed, listingVersion, refuseReview, type ReviewResult } from "@/lib/jobs/closureReview";
import { revalidateArchived } from "@/lib/jobs/revalidateArchived";

async function refuse() {
  const preview = process.env.NEXT_PUBLIC_IS_PREVIEW === "1";
  if (preview) return refuseReview({ preview, signedIn: false, isAdmin: false });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const signedIn = !!user && !user.is_anonymous;
  const account = signedIn ? await prisma.user.findUnique({ where: { id: user.id }, select: { isAdmin: true } }) : null;
  return refuseReview({ preview, signedIn, isAdmin: account?.isAdmin === true });
}

export async function archiveClosedJob(jobId: string, revision: string, sourceUrl: string): Promise<ReviewResult> {
  try {
    const refused = await refuse();
    if (refused) return refused;
    const result = await archiveReviewed(closureQuery, listingVersion(jobId, revision, sourceUrl),
      target => checkClosure(target, { get: (url, init) => fetch(url, init), signal: AbortSignal.timeout(15_000) }));
    if (result.success) revalidateArchived(jobId);
    return result;
  } catch {
    return { success: false, error: unconfirmed.archive };
  }
}

export async function dismissClosedJob(jobId: string, revision: string, sourceUrl: string): Promise<ReviewResult> {
  try {
    const refused = await refuse();
    if (refused) return refused;
    const result = await dismissReviewed(closureQuery, listingVersion(jobId, revision, sourceUrl));
    if (result.success) revalidatePath("/admin");
    return result;
  } catch {
    return { success: false, error: "Could not dismiss this job. Try again." };
  }
}
