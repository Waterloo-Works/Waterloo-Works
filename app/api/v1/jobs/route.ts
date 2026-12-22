import { listingLink, referred } from "@/lib/referral";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/utils/prisma";
import { charge, hash } from "@/lib/directory/server";
import { listing, pageOf, jobQuery, canonicalApplyUrl } from "@/lib/listings";

export const dynamic = "force-dynamic";
const json = (value: unknown, status = 200) => NextResponse.json(value, {
  status, headers: { "Cache-Control": "no-store" },
});
const contains = (q: string) => ({ contains: q.replace(/[\\_%]/g, "\\$&"), mode: "insensitive" as const });

export async function GET(req: NextRequest) {
  const query = jobQuery.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!query.success) return json({ error: "Invalid search", fields: query.error.flatten() }, 400);
  const { q, limit, offset, company, location, type } = query.data;
  const match = contains(q);
  const rows = await prisma.job.findMany({
    where: {
      status: "APPROVED", employmentType: type,
      company: company ? contains(company) : undefined,
      location: location ? contains(location) : undefined,
      ...(q ? { OR: [{ position: match }, { company: match }, { location: match }, { tags: { has: q } }] } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: offset, take: limit + 1,
    select: {
      id: true, company: true, position: true, location: true, employmentType: true,
      tags: true, createdAt: true, companyUrl: true, contactUrl: true,
    },
  });
  return json(pageOf(rows.map(({ contactUrl, ...row }) => ({
    ...row, companyUrl: row.companyUrl ? referred(row.companyUrl) : null,
    applyUrl: contactUrl?.startsWith("https://") ? referred(contactUrl) : null,
    url: "https://waterloo.app" + listingLink(row.id),
  })), limit, offset));
}

export async function POST(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_IS_PREVIEW === "1") {
    return json({ error: "Submissions are disabled. Use the signed-in draft editor at /post-job." }, 405);
  }
  const preview = req.nextUrl.searchParams.get("dryRun") === "true";
  const auth = req.headers.get("authorization") ?? "";
  const key = /^Bearer (ww_submit_[0-9a-f]{64})$/.exec(auth)?.[1];
  if (!preview && !key) return json({ error: "Use a submission token from https://waterloo.app/agents" }, 401);
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
    return json({ error: "Expected application/json" }, 415);
  if (Number(req.headers.get("content-length")) > 8192) return json({ error: "Body too large" }, 413);
  const raw = await req.text();
  if (raw.length > 8192) return json({ error: "Body too large" }, 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ error: "Invalid JSON" }, 400); }
  const parsed = listing.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid listing", fields: parsed.error.flatten() }, 422);
  const { applyUrl, ...fields } = parsed.data;
  const contactUrl = canonicalApplyUrl(applyUrl);
  if (preview) return json({ valid: true, dryRun: true, listing: { ...fields, applyUrl: contactUrl } });
  const id = "submission-" + hash(contactUrl);
  try {
    return await prisma.$transaction(async tx => {
      const token = await tx.listingToken.findUnique({ where: { digest: hash(key!) } });
      if (!token || token.expires.getTime() <= Date.now()) return json({ error: "Invalid or expired token" }, 401);
      await charge(tx, "agent:" + token.userId, 60, 3600);
      const existing = await tx.job.findFirst({ where: { OR: [{ id }, { contactUrl }] }, select: { id: true } });
      if (existing) return json({ error: "Application URL already submitted" }, 409);
      await tx.job.create({ data: {
        ...fields, id, postedBy: token.userId, status: "PENDING", contactUrl, contact: "Apply at " + fields.company,
      } });
      return json({ id, status: "PENDING", message: "Queued for review" }, 201);
    });
  } catch (err) {
    if (err instanceof Error && err.message === "RATE_LIMIT") return json({ error: "Hourly submission limit reached" }, 429);
    if (err && typeof err === "object" && "code" in err && err.code === "P2002") return json({ error: "Already submitted" }, 409);
    return json({ error: "Submission temporarily unavailable" }, 503);
  }
}
