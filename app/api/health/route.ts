import { NextResponse } from "next/server";
import { prisma } from "@/utils/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await prisma.job.findFirst({ where: { status: "APPROVED" }, select: { id: true } });
    return NextResponse.json({ ok: true }, { headers });
  } catch (err) {
    console.error("Job readiness failed", err instanceof Error ? err.name : "database",
      err && typeof err === "object" && "code" in err ? err.code : "");
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
}
