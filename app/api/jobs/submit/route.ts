import { postJob, updateJob } from "@/app/actions/jobs";
import { unconfirmed } from "@/lib/jobs/unconfirmed";
import { maxSubmissionBytes } from "@/lib/postings/attachments";

// Browser multipart uploads can exceed the server-action limit. Keep the larger limit local to this route.
export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_IS_PREVIEW === "1") {
    return Response.json({ error: "Job changes are disabled on preview." }, { status: 403 });
  }
  if (request.headers.get("x-waterloo-job") !== "save" || request.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json({ error: "Copy your text, then reload the form." }, { status: 403 });
  }
  const length = Number(request.headers.get("content-length"));
  if (!length || length > maxSubmissionBytes) {
    return Response.json({ error: "Check the upload size." }, { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  const jobId = form?.get("jobId");
  if (!form || (jobId !== null && typeof jobId !== "string")) {
    return Response.json({ error: "Invalid submission." }, { status: 400 });
  }
  try {
    const result = jobId === null ? await postJob(form) : await updateJob(jobId, form);
    return Response.json(result, { status: result.status });
  } catch {
    return Response.json({ error: unconfirmed.save }, { status: 500 });
  }
}
