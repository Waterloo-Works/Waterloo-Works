import type { SupabaseClient } from "@supabase/supabase-js";
import type { PrismaClient } from "@prisma/client";
import { profileFields, calculateCompletionScore } from "./profileFields.ts";
import {
  getResumePath,
  deleteResumeServer,
  publicProfile,
  uploadResumeServer,
} from "./resume-upload-server.ts";
import { maxFileSize, validateFile } from "../resume/review/file.ts";

type Store = Pick<PrismaClient["userProfile"], "findUnique" | "update" | "create">;
const reply = (body: object, status: number) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const changed = () => reply({ error: "Your profile changed in another tab. Reload before saving." }, 409);

// A profile change and the new reference share one database write. Never delete
// a previous attachment until its replacement is committed.
export async function saveResume(request: Request, userId: string, supabase: SupabaseClient, store: Store) {
  if (
    request.headers.get("x-waterloo-profile") !== "save" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    return reply({ error: "Reload the editor to review your resume before saving." }, 409);
  }
  if (Number(request.headers.get("content-length")) > maxFileSize + 512 * 1024) {
    return reply({ error: "The upload is too large." }, 413);
  }
  const form = await request.formData().catch(() => null);
  const action = form?.get("action");
  const file = form?.get("resume");
  const revision = form?.get("revision");
  if (
    !form ||
    typeof revision !== "string" ||
    !(
      (action === "remove" && !file) ||
      (action === "replace" && file instanceof File && form.getAll("resume").length === 1)
    )
  ) {
    return reply({ error: "Check the attachment and try again." }, 400);
  }
  let draft: unknown;
  try {
    draft = JSON.parse(String(form.get("fields")));
  } catch {
    draft = null;
  }
  const fields = profileFields.safeParse(draft);
  if (!fields.success) return reply({ error: "Check your profile fields and links." }, 400);
  if (file instanceof File) {
    const issue = await validateFile(file);
    if (issue) return reply({ error: issue }, 400);
  }
  const where = { userId };
  const previous = await store.findUnique({ where });
  if (revision !== (previous?.updatedAt.toISOString() ?? "new")) return changed();
  if (!previous?.resumeUrl && action === "remove") return changed();
  const oldPath = getResumePath(previous?.resumeUrl ?? null, userId);
  let uploaded: { path: string; fileName: string } | undefined;
  if (file instanceof File) {
    try {
      uploaded = await uploadResumeServer(supabase, userId, file);
    } catch {
      return reply({ error: "Could not store the resume. Your changes are still here. Try again." }, 502);
    }
  }
  const next = {
    ...fields.data,
    resumeUrl: uploaded?.path ?? null,
    resumeFileName: uploaded?.fileName ?? null,
    resumeUploadedAt: uploaded ? new Date() : null,
    // The browser's text and search index are ephemeral. Discard any legacy parse.
    resumeRawText: null,
    resumeParsedAt: null,
    resumeParsingError: null,
  };
  const completionScore = calculateCompletionScore({ ...previous, ...next });
  const data = { ...next, completionScore, isComplete: completionScore >= 80 };
  let saved;
  try {
    saved = previous
      ? await store.update({ where: { id: previous.id, updatedAt: previous.updatedAt }, data })
      : await store.create({ data: { ...data, userId } });
  } catch (error) {
    if (uploaded) {
      try {
        const current = await store.findUnique({ where, select: { resumeUrl: true } });
        if (current?.resumeUrl !== uploaded.path) await deleteResumeServer(supabase, uploaded.path);
      } catch {
        console.error("Resume cleanup needs a retry");
      }
    }
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error.code === "P2025" || error.code === "P2002")
    )
      return changed();
    return reply(
      { error: "Could not confirm the save. Reload to check your profile before retrying." },
      500,
    );
  }
  let cleanupWarning = false;
  if (oldPath && oldPath !== saved.resumeUrl) {
    try {
      await deleteResumeServer(supabase, oldPath);
    } catch {
      cleanupWarning = true;
      console.error("Previous resume cleanup failed");
    }
  }
  return reply({ success: true, profile: publicProfile(saved), cleanupWarning }, 200);
}
