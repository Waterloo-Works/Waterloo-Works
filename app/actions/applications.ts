"use server";

import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";
import { ApplicationStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";

export type ApplicationWithJob = {
  id: string;
  jobId: string;
  status: ApplicationStatus;
  appliedAt: Date;
  notes: string | null;
  job: {
    id: string;
    company: string;
    companyImageUrl: string | null;
    position: string;
    location: string;
    employmentType: string;
    salaryMin: string | null;
    salaryMax: string | null;
    contactUrl: string | null;
  };
};

/**
 * Get user's applications with job details
 */
export async function getMyApplications(): Promise<ApplicationWithJob[]> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return [];
    }

    const applications = await prisma.application.findMany({
      where: { userId: user.id, job: { status: "APPROVED" } },
      include: {
        job: {
          select: {
            id: true,
            company: true,
            companyImageUrl: true,
            position: true,
            location: true,
            employmentType: true,
            salaryMin: true,
            salaryMax: true,
            contactUrl: true,
          },
        },
      },
      orderBy: { appliedAt: "desc" },
    });

    return applications;
  } catch (error) {
    console.error("Get applications error:", error);
    return [];
  }
}

/**
 * Get application statistics for the user
 */
export async function getApplicationStats() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        total: 0,
        pending: 0,
        viewed: 0,
        interviewing: 0,
        rejected: 0,
        accepted: 0,
      };
    }

    const applications = await prisma.application.groupBy({
      by: ["status"],
      where: { userId: user.id },
      _count: true,
    });

    const stats = {
      total: 0,
      pending: 0,
      viewed: 0,
      interviewing: 0,
      rejected: 0,
      accepted: 0,
    };

    applications.forEach((group) => {
      stats.total += group._count;
      stats[group.status.toLowerCase() as keyof typeof stats] = group._count;
    });

    return stats;
  } catch (error) {
    console.error("Get application stats error:", error);
    return {
      total: 0,
      pending: 0,
      viewed: 0,
      interviewing: 0,
      rejected: 0,
      accepted: 0,
    };
  }
}

/**
 * Delete an application (withdraw)
 */
export async function withdrawApplication(applicationId: string) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      throw new Error("User not authenticated");
    }

    // Verify the application belongs to the user
    const application = await prisma.application.findFirst({
      where: {
        id: applicationId,
        userId: user.id,
      },
    });

    if (!application) {
      throw new Error("Application not found");
    }

    await prisma.application.delete({
      where: { id: applicationId },
    });

    revalidatePath("/applications");
    revalidatePath("/job-search");

    return { success: true };
  } catch (error) {
    console.error("Withdraw application error:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to withdraw application",
    };
  }
}
