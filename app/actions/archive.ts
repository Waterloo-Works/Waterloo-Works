"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";
import { archiveUpdate, decideArchive } from "@/lib/jobs/archive";

export async function archiveJob(jobId: string, revision: string, evidence: unknown, confirmation: unknown) {
  if (typeof jobId !== "string" || !jobId || jobId.length > 255) return { success: false, error: "Invalid job." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const signedIn = !!user && !user.is_anonymous;
  const admin = signedIn ? await prisma.user.findUnique({ where: { id: user.id }, select: { isAdmin: true } }) : null;
  const job = signedIn && admin?.isAdmin ? await prisma.job.findUnique({
    where: { id: jobId }, select: { status: true, updatedAt: true, position: true },
  }) : null;
  const decision = decideArchive({
    preview: process.env.NEXT_PUBLIC_IS_PREVIEW === "1",
    signedIn,
    isAdmin: admin?.isAdmin === true,
    status: job?.status ?? "",
    position: job?.position ?? "",
    revision,
    currentRevision: job?.updatedAt.toISOString() ?? "",
    evidence,
    confirmation,
  });
  if (!decision.ok) return { success: false, error: decision.error };
  if (typeof evidence !== "string") return { success: false, error: "Add what showed it was closed." };
  try {
    const update = archiveUpdate(jobId, revision, evidence, new Date());
    await prisma.job.update(update);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2025") {
      return { success: false, error: "This listing changed. Reload it." };
    }
    return { success: false, error: "Could not archive this job." };
  }
  revalidatePath("/admin");
  revalidatePath("/admin/archived");
  revalidatePath("/my-jobs");
  revalidatePath("/bookmarks");
  revalidatePath("/job-search");
  revalidatePath("/jobs");
  revalidatePath(`/jobs/${jobId}`);
  return { success: true };
}
