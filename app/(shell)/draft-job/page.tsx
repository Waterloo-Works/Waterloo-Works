import { notFound } from "next/navigation";
import { draftPath } from "@/lib/drafts/config";
import DraftPage, { draftMetadata } from "../post-job/DraftPage";

// The deployment setting is read per request; a static build would freeze its answer.
export const dynamic = "force-dynamic";
export const metadata = draftMetadata("/draft-job");

export default function DraftJobPage() {
  // The preview's draft page is /post-job.
  if (draftPath() !== "/draft-job") notFound();
  return <DraftPage path="/draft-job" />;
}
