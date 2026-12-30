import { charge } from "@/lib/directory/server";
import { importJob } from "@/lib/postings/importJob.server";
import { importRequest } from "@/lib/postings/importRequest";
import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";

export async function POST(request: Request) {
  return importRequest(request, {
    preview: process.env.NEXT_PUBLIC_IS_PREVIEW === "1",
    async userId() {
      const client = await createClient();
      const { data: { user }, error } = await client.auth.getUser();
      return error || !user || user.is_anonymous ? null : user.id;
    },
    async charge(scopes) {
      await prisma.$transaction(async tx => {
        for (const [scope, max] of scopes) await charge(tx, scope, max, 3600);
      });
    },
    read: importJob,
    employers: () => prisma.company.findMany({ select: { name: true, website: true, careersUrl: true } }),
  });
}
