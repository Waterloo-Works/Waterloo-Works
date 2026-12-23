import { NextRequest, NextResponse } from "next/server";
import { paging, pageOf } from "@/lib/listings";
import { searchPeople } from "@/lib/directory/server";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const query = paging.strict().safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!query.success) return NextResponse.json({ error: "Invalid search" }, { status: 400 });
  const { q, limit, offset } = query.data;
  const rows = await searchPeople(q, offset, limit + 1);
  return NextResponse.json(pageOf(rows, limit, offset), { headers: { "Cache-Control": "private, no-store" } });
}
