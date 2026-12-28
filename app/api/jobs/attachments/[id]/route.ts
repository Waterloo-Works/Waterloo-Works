import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";
import { downloadAttachment } from "@/lib/postings/jobStorage";

function unavailable() {
  return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return unavailable();
  const file = await prisma.jobAttachment.findUnique({
    where: { id },
    select: { id: true, name: true, job: { select: { status: true, postedBy: true } } },
  });
  if (!file) return unavailable();
  if (file.job.status !== "APPROVED") {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return unavailable();
    if (user.id !== file.job.postedBy) {
      const account = await prisma.user.findUnique({ where: { id: user.id }, select: { isAdmin: true } });
      if (!account?.isAdmin) return unavailable();
    }
  }
  try {
    return await downloadAttachment(file);
  } catch {
    return new Response(null, { status: 502 });
  }
}
