import { revalidatePath } from "next/cache";

// Every page that shows a published or archived job.
export function revalidateArchived(jobId: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/archived");
  revalidatePath("/my-jobs");
  revalidatePath("/bookmarks");
  revalidatePath("/job-search");
  revalidatePath("/jobs");
  revalidatePath(`/jobs/${jobId}`);
}
