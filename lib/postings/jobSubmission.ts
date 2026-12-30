import { z } from "zod";
import { kinds } from "../listings.ts";
import { checkAttachments, maxAttachments, type JobAttachment } from "./attachments.ts";
import { exampleRefusal } from "./examplePosting.ts";

const text = z.string().trim().max(300);
const link = z.string().trim().max(2048).transform(value => value || null);
const website = link.refine(value => !value || z.url({ protocol: /^https?$/ }).safeParse(value).success);
const jobFields = z.object({
  company: text.min(1),
  companyUrl: website,
  position: text.min(1),
  contact: text.min(1),
  contactUrl: link.refine(value => !value || z.url({ protocol: /^(https?|mailto)$/ }).safeParse(value).success),
  location: text.min(1),
  employmentType: z.enum(kinds),
  salaryMin: text.transform(value => value || null),
  salaryMax: text.transform(value => value || null),
  notes: z.string().max(100_000).transform(value => value || null),
}).strict();

type Previous = { updatedAt: Date; attachments: JobAttachment[] };
export const staleJob = { status: 409, error: "This job changed. Reload before saving." };

// While files are not offered, a save ignores file and removal fields, so the job still saves without storage.
export async function readJobSubmission(form: FormData, previous: Previous | null, offered: boolean) {
  if (form.get("revision") !== (previous?.updatedAt.toISOString() ?? null)) return staleJob;
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("fields")));
  } catch {
    raw = null;
  }
  if (!previous && raw && typeof raw === "object") {
    const example = exampleRefusal(raw as Record<string, unknown>);
    if (example) return { status: 400, error: example.message };
  }
  const fields = jobFields.safeParse(raw);
  if (!fields.success) return { status: 400, error: "Check the job details and links." };

  const saved = previous?.attachments ?? [];
  const removed = offered ? form.getAll("remove") : [];
  const remove = saved.filter(file => removed.includes(file.id)).map(file => file.id);
  const files = offered ? form.getAll("attachment") : [];
  if (remove.length !== removed.length || files.length > maxAttachments || !files.every(file => file instanceof File)) {
    return { status: 400, error: "Check the attachments." };
  }
  const issue = await checkAttachments(files, saved.length - remove.length);
  if (issue) return { status: 400, error: issue };
  return { fields: fields.data, files, remove };
}
