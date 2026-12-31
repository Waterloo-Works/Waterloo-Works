"use server";

import { hideArchiveReason } from "@/lib/jobs/archive";
import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";
import { revalidatePath } from "next/cache";
import { publicJobs } from "@/lib/publicListings";
import { getFaviconUrl } from "@/lib/favicon";
import { prisma as prismaClient } from "@/utils/prisma";
import { provisionOAuthUser } from "@/lib/auth/provision-user";
import { readJobSubmission, staleJob } from "@/lib/postings/jobSubmission";
import { publicPay } from "@/lib/postings/pay";
import { cleanUpAttachments, uploadAttachments } from "@/lib/postings/jobStorage";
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

async function saveJob(form: FormData, jobId?: string) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user || user.is_anonymous) return { status: 401, error: "Sign in to save a job." };
  if (!(form instanceof FormData)) return { status: 400, error: "Invalid submission." };

  const previous = jobId ? await prisma.job.findUnique({
    where: { id: jobId, postedBy: user.id },
    select: { id: true, updatedAt: true, status: true, attachments: true },
  }) : null;
  if (jobId && !previous) return { status: 404, error: "Job not found." };
  const submission = await readJobSubmission(form, previous, filesOffered(process.env.SUPABASE_SECRET_KEY));
  if ("error" in submission) return submission;
  const { fields, files, remove } = submission;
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
      await prisma.job.update({
        where: { id: previous.id, postedBy: user.id, updatedAt: previous.updatedAt },
        data: {
          ...fields, status: "PENDING", rejectionReason: null, reviewedBy: null, archivedAt: null, archiveReason: null,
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
    return { status: 500, error: "Could not confirm the save. Check My Jobs before retrying." };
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

		const updatedJob = await prisma.job.update({
			where: { id: jobId, status: "PENDING", updatedAt: new Date(revision) },
			data: {
				status: "APPROVED",
				reviewedBy: user.id,
			},
		});

		// Notify users with global job alerts (region = 'ALL') if models exist
		try {
			const models = prismaClient as unknown as {
				jobAlert?: {
					findMany: (args: { where: { active: boolean } }) => Promise<{ userId: string }[]>;
				};
				notification?: {
					createMany: (args: { data: { userId: string; type: string; payload: unknown }[] }) => Promise<unknown>;
				};
			};
			if (models.jobAlert && models.notification) {
				const alerts = await models.jobAlert.findMany({ where: { active: true } });
				if (alerts.length > 0) {
					const data = alerts
						.filter(a => a.userId !== updatedJob.postedBy)
						.map(a => ({
							userId: a.userId,
							type: "job_alert",
							payload: {
								jobId: updatedJob.id,
								company: updatedJob.company,
								position: updatedJob.position,
								location: updatedJob.location,
								createdAt: new Date().toISOString(),
							},
						}));
					if (data.length) await models.notification.createMany({ data });
				}
			}
		} catch (e) {
			console.warn("Notifications not initialized or failed:", e);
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
		return { success: false, error: "Failed to approve job" };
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
		return { success: false, error: "Failed to reject job" };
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
