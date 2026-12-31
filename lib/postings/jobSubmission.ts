import { z } from "zod";
import { kinds } from "../listings.ts";
import { checkAttachments, maxAttachments, type JobAttachment } from "./attachments.ts";
import { exampleRefusal } from "./examplePosting.ts";
import { applyLink, website } from "./jobForm.ts";
import { cashColumns, cashSchema, equityColumns, equitySchema } from "./pay.ts";

const text = z.string().trim().max(300);
const jobFields = z.object({
  company: text.min(1),
  companyUrl: website,
  position: text.min(1),
  contact: text.min(1),
  contactUrl: applyLink,
  location: text.min(1),
  employmentType: z.enum(kinds),
  // The typed pay, read only by the example check. Stored pay comes from cash.
  salaryMin: text.optional(),
  salaryMax: text.optional(),
  cash: z.union([z.literal("keep"), cashSchema.nullable()]),
  equity: equitySchema.nullable(),
  notes: z.string().max(100_000),
}).strict();

type Previous = { updatedAt: Date; notes?: string | null; attachments: JobAttachment[] };
export const staleJob = { status: 409, error: "This job changed. Copy your text, then reload." };

// Null means the board still supplies the text. A blank edit must not turn that into a deliberate clear.
function savedDescription(notes: string, previous: Previous | null) {
  if (previous?.notes === null && !notes.trim()) return null;
  return notes;
}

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
  if (!fields.success || (!previous && fields.data.cash === "keep")) {
    return { status: 400, error: "Check the job details, pay and links." };
  }

  const saved = previous?.attachments ?? [];
  const removed = offered ? form.getAll("remove") : [];
  const remove = saved.filter(file => removed.includes(file.id)).map(file => file.id);
  const files = offered ? form.getAll("attachment") : [];
  if (remove.length !== removed.length || files.length > maxAttachments || !files.every(file => file instanceof File)) {
    return { status: 400, error: "Check the attachments." };
  }
  const issue = await checkAttachments(files, saved.length - remove.length);
  if (issue) return { status: 400, error: issue };
  const { salaryMin: _typedMin, salaryMax: _typedMax, cash, equity, notes, ...details } = fields.data;
  const pay = { ...equityColumns(equity), ...(cash === "keep" ? {} : cashColumns(cash)) };
  return { fields: { ...details, notes: savedDescription(notes, previous), ...pay }, files, remove };
}
