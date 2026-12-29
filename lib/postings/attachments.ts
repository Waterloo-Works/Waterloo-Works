import { maxFileSize, validateFile } from "../resume/review/file.ts";

export type JobAttachment = { id: string; name: string };
export type SavedJob = { id: string; revision: string; attachments: JobAttachment[] };
export const maxAttachments = 3;
export const maxSubmissionBytes = maxAttachments * maxFileSize + 512 * 1024;
export const attachmentTypes = {
  "application/pdf": [".pdf"],
  "application/msword": [".doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
};
export const formatError = "Choose a PDF, Word, JPG or PNG file.";

export async function checkAttachments(files: File[], savedCount: number) {
  if (files.length + savedCount > maxAttachments) return `Attach up to ${maxAttachments} files.`;
  for (const file of files) {
    if (!file.size || file.size > maxFileSize) return "Choose a nonempty file up to 5 MB.";
    if (file.name.length > 255 || /[\\/\p{Cc}\p{Cf}]/u.test(file.name)) return "Rename the file and try again.";
    const extensions = Object.entries(attachmentTypes).find(([type]) => file.type === type)?.[1];
    if (!extensions?.some(ext => file.name.toLowerCase().endsWith(ext))) return formatError;
    if (file.type === "image/png" || file.type === "image/jpeg") {
      const signature = file.type === "image/png" ? [137, 80, 78, 71, 13, 10, 26, 10] : [255, 216, 255];
      const head = new Uint8Array(await file.slice(0, signature.length).arrayBuffer());
      if (!signature.every((byte, i) => head[i] === byte)) return "The file does not match its image type.";
    } else {
      const issue = await validateFile(file);
      if (issue) return issue;
    }
  }
}

export function attachmentUrl(id: string) {
  return `/api/jobs/attachments/${id}`;
}

// Files are offered only once the server-only storage key is set; callers pass the server's value.
export function filesOffered(secretKey: string | undefined) {
  return Boolean(secretKey?.trim());
}

// Saved files are hidden while the storage key is unset, so pages show no link and an edit loads nothing to remove; callers pass the server's value.
export function visibleAttachments<T>(files: T[], secretKey: string | undefined) {
  return filesOffered(secretKey) ? files : [];
}

// The saved list a form opened with. A refresh can later give the page files the form never showed; those must not become removals.
export function openedSaved(initial: SavedJob | undefined, offered: boolean) {
  return initial && (offered ? initial : { ...initial, attachments: [] });
}

// A form opened with the key unset adopts the saved list once the key returns: the page shows the same revision, the form has no saved files yet and shows none. After adoption the baseline holds files, so a later refresh cannot restore what the poster removed.
export function adoptedSaved(opened: SavedJob | undefined, latest: SavedJob | undefined, shownFiles: number, offered: boolean) {
  if (!offered || !latest || !opened || opened === latest || opened.revision !== latest.revision) return null;
  if (opened.attachments.length > 0 || shownFiles > 0 || latest.attachments.length === 0) return null;
  return latest;
}

export function jobSubmission(fields: object, files: (JobAttachment | File)[], saved?: SavedJob) {
  const form = new FormData();
  form.set("fields", JSON.stringify(fields));
  if (saved) {
    form.set("jobId", saved.id);
    form.set("revision", saved.revision);
    for (const original of saved.attachments) {
      if (!files.some(file => "id" in file && file.id === original.id)) form.append("remove", original.id);
    }
  }
  for (const file of files) {
    if (file instanceof File) form.append("attachment", file);
  }
  return form;
}
