import type { Job, PrismaClient } from "@prisma/client";

type Store = Pick<PrismaClient, "jobAlert" | "notification">;

/** Whether this job was ever public. Read it before the approval, or the poster's next edit can answer for the job. */
export async function wasPublished(db: Store, jobId: string) {
  // Finds an alert somebody got for the job as well as the record below.
  const found = await db.notification.findFirst({
    where: { payload: { path: ["jobId"], equals: jobId } }, select: { id: true },
  });
  return found !== null;
}

// An edit sends a public job back to review and nothing on the job then says it was public. When its first approval
// reached nobody there is no alert to say so either, so the edit leaves this record. The inbox lists only "job_alert".
export async function recordPublished(db: Store, job: Pick<Job, "id" | "postedBy">) {
  await db.notification.createMany({
    data: [{
      id: `published:${job.id}`, userId: job.postedBy, type: "job_published", payload: { jobId: job.id }, readAt: new Date(),
    }],
    skipDuplicates: true,
  });
}

/** One alert for each person with alerts on, however many regions they follow. */
export async function sendNewJobAlerts(db: Store, job: Pick<Job, "id" | "company" | "position" | "location" | "postedBy">) {
  const people = await db.jobAlert.findMany({
    where: { active: true, userId: { not: job.postedBy } }, distinct: ["userId"], select: { userId: true },
  });
  const { id: jobId, company, position, location } = job;
  await db.notification.createMany({
    data: people.map(({ userId }) => ({ userId, type: "job_alert", payload: { jobId, company, position, location } })),
  });
}
