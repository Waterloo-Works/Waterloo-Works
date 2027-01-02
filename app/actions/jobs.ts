"use server";

import { hideArchiveReason } from "@/lib/jobs/archive";
import { recordPublished, sendNewJobAlerts, wasPublished } from "@/lib/jobs/newJobAlerts";
import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";
import { revalidatePath } from "next/cache";
import { publicJobs, renamedDescription } from "@/lib/publicListings";
import { getFaviconUrl } from "@/lib/favicon";
import { provisionOAuthUser } from "@/lib/auth/provision-user";
import { apiJobContact, apiJobIdPrefix } from "@/lib/listings";
import { readJobSubmission, staleJob } from "@/lib/postings/jobSubmission";
import { publicPay } from "@/lib/postings/pay";
import { cleanUpAttachments, uploadAttachments } from "@/lib/postings/jobStorage";
import { unconfirmed } from "@/lib/jobs/unconfirmed";
import { filesOffered, visibleAttachments } from "@/lib/postings/attachments";

export async function getJobs() {
  return publicJobs();
}

export async function postJob(form: FormData) {
  if (process.env.NEXT_PUBLIC_IS_PREVIEW === "1") {
    return { status: 403, error: "Job changes are disabled on preview. Use the draft editor." };
  }
  return saveJob(form);
}

export async function updateJob(jobId: string, form: FormData) {
  if (process.env.NEXT_PUBLIC_IS_PREVIEW === "1") {
    return { status: 403, error: "Job changes are disabled on preview. Use the draft editor." };
  }
  if (typeof jobId !== "string" || !jobId || jobId.length > 255) return { status: 400, error: "Invalid job." };
  return saveJob(form, jobId);
}

// Written out because TypeScript infers a type without `error` when it reads jobSubmission.ts first, as a full check does.
async function saveJob(form: FormData, jobId?: string): Promise<{ status: number; error?: string; success?: boolean }> {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user || user.is_anonymous) return { status: 401, error: "Sign in to save a job." };
  if (!(form instanceof FormData)) return { status: 400, error: "Invalid submission." };

  const previous = jobId ? await prisma.job.findUnique({
    where: { id: jobId, postedBy: user.id },
    select: {
      id: true, updatedAt: true, status: true, notes: true, attachments: true, sourceGoneAt: true,
      company: true, position: true, contact: true, contactUrl: true,
    },
  }) : null;
  if (jobId && !previous) return { status: 404, error: "Job not found." };
  const submission = await readJobSubmission(form, previous, filesOffered(process.env.SUPABASE_SECRET_KEY));
  if ("error" in submission) return submission;
  const { fields, files, remove } = submission;
  if (previous && previous.id.startsWith(apiJobIdPrefix) && fields.company !== previous.company &&
      previous.contact === apiJobContact(previous.company) && fields.contact === previous.contact) {
    fields.contact = apiJobContact(fields.company);
  }
  if (previous && fields.notes === null &&
      (fields.position !== previous.position || fields.company !== previous.company)) {
    const copy = await renamedDescription(previous, fields);
    if ("error" in copy) return copy;
    fields.notes = copy.notes;
  }
  if (!previous) {
    await provisionOAuthUser(user, async account => {
      await prisma.user.upsert({ where: { id: user.id }, create: account, update: {} });
    });
  }

  let uploaded;
  try {
    uploaded = await uploadAttachments(files);
  } catch {
    return { status: 502, error: "Could not upload the attachments. Try again." };
  }
  try {
    // Change file references and return the job to review in the same write.
    if (previous) {
      // Archived jobs were public too. The record comes before the save, so no approval can miss it, and it stays true
      // if the save fails. Alerts never stop a poster from saving.
      if (previous.status === "APPROVED" || previous.status === "ARCHIVED") {
        await recordPublished(prisma, { id: previous.id, postedBy: user.id })
          .catch(error => console.warn("Could not record that the job was public:", error));
      }
      // A new title, company or link may describe a page that is still there, so the next public read asks it again.
      const moved = fields.position !== previous.position || fields.company !== previous.company ||
        fields.contactUrl !== previous.contactUrl;
      await prisma.job.update({
        where: { id: previous.id, postedBy: user.id, updatedAt: previous.updatedAt },
        data: {
          ...fields, status: "PENDING", rejectionReason: null, reviewedBy: null, archivedAt: null, archiveReason: null,
          sourceGoneAt: moved ? null : undefined,
          attachments: { create: uploaded, deleteMany: { id: { in: remove } } },
        },
      });
    } else {
      await prisma.job.create({
        data: { ...fields, postedBy: user.id, status: "PENDING", attachments: { create: uploaded } },
      });
    }
  } catch (error) {
    await cleanUpAttachments(uploaded.map(file => file.id));
    if (error && typeof error === "object" && "code" in error && error.code === "P2025") return staleJob;
    return { status: 500, error: unconfirmed.save };
  }

  await cleanUpAttachments(remove);
  revalidatePath("/my-jobs");
  revalidatePath("/admin");
  if (previous?.status === "APPROVED") {
    revalidatePath("/jobs");
    revalidatePath("/explore");
    revalidatePath("/job-search");
    revalidatePath("/companies", "layout");
  }
  return { status: 200, success: true };
}

export async function approveJob(jobId: string, revision: string) {
  if (process.env.NEXT_PUBLIC_IS_PREVIEW === "1") {
    return { success: false, error: "Job changes are disabled on preview. Use the draft editor." };
  }
	try {
		const supabase = await createClient();
		const {
			data: { user },
		} = await supabase.auth.getUser();

		if (!user) {
			return { success: false, error: "You must be logged in" };
		}

		// Check if user is admin
		const userRecord = await prisma.user.findUnique({
			where: { id: user.id },
			select: { isAdmin: true },
		});

		if (!userRecord?.isAdmin) {
			return { success: false, error: "You must be an admin to approve jobs" };
		}

		// An unreadable answer counts as public, because a missed alert is better than a repeated one.
		const publicBefore = await wasPublished(prisma, jobId).catch(error => {
			console.warn("Could not read whether the job was public:", error);
			return true;
		});

		const updatedJob = await prisma.job.update({
			where: { id: jobId, status: "PENDING", updatedAt: new Date(revision) },
			data: {
				status: "APPROVED",
				reviewedBy: user.id,
			},
		});

		if (!publicBefore) {
			await sendNewJobAlerts(prisma, updatedJob).catch(error => console.warn("Could not send job alerts:", error));
		}

		revalidatePath("/admin");
		revalidatePath("/jobs");
		revalidatePath("/my-jobs");

		return { success: true };
	} catch (error) {
		if (error && typeof error === "object" && "code" in error && error.code === "P2025") {
			return { success: false, error: "This listing changed. Reload it." };
		}
		console.error("Error approving job:", error);
		return { success: false, error: unconfirmed.approval };
	}
}

export async function rejectJob(jobId: string, reason: string, revision: string) {
  if (process.env.NEXT_PUBLIC_IS_PREVIEW === "1") {
    return { success: false, error: "Job changes are disabled on preview. Use the draft editor." };
  }
	try {
		const supabase = await createClient();
		const {
			data: { user },
		} = await supabase.auth.getUser();

		if (!user) {
			return { success: false, error: "You must be logged in" };
		}

		// Check if user is admin
		const userRecord = await prisma.user.findUnique({
			where: { id: user.id },
			select: { isAdmin: true },
		});

		if (!userRecord?.isAdmin) {
			return { success: false, error: "You must be an admin to reject jobs" };
		}

		if (!reason.trim()) {
			return { success: false, error: "Rejection reason is required" };
		}

		await prisma.job.update({
			where: { id: jobId, status: "PENDING", updatedAt: new Date(revision) },
			data: {
				status: "REJECTED",
				reviewedBy: user.id,
				rejectionReason: reason,
			},
		});

		revalidatePath("/admin");
		revalidatePath("/my-jobs");

		return { success: true };
	} catch (error) {
		if (error && typeof error === "object" && "code" in error && error.code === "P2025") {
			return { success: false, error: "This listing changed. Reload it." };
		}
		console.error("Error rejecting job:", error);
		return { success: false, error: unconfirmed.rejection };
	}
}

export async function getMyJobs() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const jobs = await prisma.job.findMany({
    where: { postedBy: user.id },
    include: {
      attachments: { select: { id: true, name: true }, orderBy: { name: "asc" } },
      reviewer: { select: { fullName: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return jobs.map(job => ({ ...publicPay(hideArchiveReason(job)), attachments: visibleAttachments(job.attachments, process.env.SUPABASE_SECRET_KEY), companyImageUrl: getFaviconUrl(job.companyUrl) }));
}

export async function getJobById(jobId: string) {
	try {
		const supabase = await createClient();
		const {
			data: { user },
		} = await supabase.auth.getUser();

		if (!user) {
			return null;
		}

		const job = await prisma.job.findUnique({
			where: { id: jobId },
      include: { attachments: { select: { id: true, name: true }, orderBy: { name: "asc" } } },
		});

		// Verify the user owns this job
		if (!job || job.postedBy !== user.id) {
			return null;
		}

		return { ...publicPay(hideArchiveReason(job)), attachments: visibleAttachments(job.attachments, process.env.SUPABASE_SECRET_KEY), companyImageUrl: getFaviconUrl(job.companyUrl) };
	} catch (error) {
		console.error("Error fetching job:", error);
		return null;
	}
}
