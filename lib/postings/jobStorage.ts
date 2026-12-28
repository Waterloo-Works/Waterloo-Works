import "server-only";
import { createClient } from "@supabase/supabase-js";
import { prisma } from "@/utils/prisma";
import type { JobAttachment } from "./attachments";

// Session credentials must not allow a poster to overwrite or share an unreviewed object.
function bucket() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Job storage is not configured");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage.from("job-attachments");
}

export async function uploadAttachments(files: File[]) {
  const attempted: JobAttachment[] = [];
  if (!files.length) return attempted;
  const storage = bucket();
  try {
    for (const file of files) {
      const id = crypto.randomUUID();
      // Include the current object in cleanup if Storage writes it but its response is lost.
      attempted.push({ id, name: file.name });
      const { error } = await storage.upload(id, file, { upsert: false, cacheControl: "0" });
      if (error) throw error;
    }
    return attempted;
  } catch (error) {
    await cleanUpAttachments(attempted.map(file => file.id));
    throw error;
  }
}

export async function cleanUpAttachments(ids: string[]) {
  if (!ids.length) return;
  try {
    // A database timeout does not tell us whether the transaction committed.
    const saved = await prisma.jobAttachment.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const unused = ids.filter(id => !saved.some(file => file.id === id));
    if (!unused.length) return;
    const { error } = await bucket().remove(unused);
    if (error) throw error;
  } catch {
    console.error("Unreferenced job attachment cleanup failed");
  }
}

export async function downloadAttachment(file: JobAttachment) {
  const { data, error } = await bucket().download(file.id);
  if (error) throw error;
  const name = encodeURIComponent(file.name).replace(/['()*]/g, char => `%${char.charCodeAt(0).toString(16)}`);
  return new Response(data, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
      "Content-Type": "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
