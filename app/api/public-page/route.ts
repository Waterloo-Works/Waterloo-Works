import { publicPageStatus } from "@/lib/publicPage";
import { prisma } from "@/utils/prisma";

export const dynamic = "force-dynamic";

// Answers no listing text, so the missing-page check cannot reveal a job, company or resource.
export async function GET(request: Request) {
  const status = await publicPageStatus(new URL(request.url).searchParams.get("path") ?? "", prisma);
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}
