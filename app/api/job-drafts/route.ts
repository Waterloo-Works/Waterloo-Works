import { draftAccess } from "@/lib/drafts/access";
import { validateRequest } from "@/lib/drafts/handler";
import { isDuplicate } from "@/lib/drafts/policy";
import { prisma } from "@/utils/prisma";

export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_IS_PREVIEW !== "1") return new Response(null, { status: 404 });
  return validateRequest(request, draftAccess, async draft => {
    const jobs = await prisma.job.findMany({
      where: { status: "APPROVED", company: { equals: draft.company, mode: "insensitive" } },
      select: { position: true, location: true, contactUrl: true },
    });
    return isDuplicate(draft, jobs);
  });
}
