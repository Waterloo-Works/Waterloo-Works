"use server";

import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";
import { Prisma } from "@prisma/client";
import { bookmarkRemoval, canCreateBookmark } from "@/lib/jobs/archive";
import { sessionReadFailed } from "@/lib/jobs/sessionRead";

type BookmarkModel = {
  findUnique(args: { where: { userId_jobId: { userId: string; jobId: string } } }): Promise<{ id: string } | null>;
  delete(args: { where: { id: string } }): Promise<unknown>;
  create(args: { data: { userId: string; jobId: string } }): Promise<unknown>;
  findMany(args: { where: { userId: string }; select: { jobId: true } }): Promise<{ jobId: string }[]>;
  deleteMany(args: { where: { userId: string; jobId: string } }): Promise<unknown>;
};

async function saveApprovedBookmark(userId: string, jobId: string) {
  try {
    await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ status: string }>>`
        SELECT status::text AS status FROM public."Job" WHERE id = ${jobId} FOR UPDATE
      `;
      if (!canCreateBookmark(locked.length === 1 ? locked[0].status : null)) throw new Error("unavailable");
      await tx.bookmark.create({ data: { userId, jobId } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return true;
  } catch {
    return false;
  }
}

export async function removeBookmark(jobId: unknown) {
  try {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (sessionReadFailed(error)) return { success: false, error: "Could not update bookmark" } as const;
    if (!user) return { success: false, error: "Not authenticated" } as const;
    const where = bookmarkRemoval(user.id, jobId);
    if (!where) return { success: false, error: "Could not update bookmark" } as const;
    await prisma.bookmark.deleteMany({ where });
    return { success: true, bookmarked: false } as const;
  } catch {
    return { success: false, error: "Could not update bookmark" } as const;
  }
}

export async function toggleBookmark(jobId: string) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (sessionReadFailed(error)) return { success: false, error: "Could not update bookmark" } as const;
    if (!user) return { success: false, error: "Not authenticated" } as const;
    if (!bookmarkRemoval(user.id, jobId)) return { success: false, error: "Could not save this job." } as const;

    const models = prisma as unknown as { bookmark?: BookmarkModel };
    console.log("models", models);
        if (!models.bookmark) return { success: false, error: "Bookmarks are not enabled" } as const;

    const existing = await models.bookmark.findUnique({
      where: { userId_jobId: { userId: user.id, jobId } },
    });

    if (existing) {
      await models.bookmark.delete({ where: { id: existing.id } });
      return { success: true, bookmarked: false } as const;
    }
    const saved = await saveApprovedBookmark(user.id, jobId);
    if (!saved) return { success: false, error: "Could not save this job." } as const;
    return { success: true, bookmarked: true } as const;
  } catch (e: unknown) {
    return { success: false, error: "Server error updating bookmark" } as const;
  }
}

// One server-side lookup of the session's own bookmarks: null when signed out. The identity comes only
// from the request's session cookie, never from the caller.
export async function getSavedJobIds(): Promise<Set<string> | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (sessionReadFailed(error)) throw error;
  if (!user) return null;
  const models = prisma as unknown as { bookmark?: BookmarkModel };
  if (!models.bookmark) return new Set<string>();
  const rows = await models.bookmark.findMany({
    where: { userId: user.id },
    select: { jobId: true },
  });
  return new Set(rows.map((r) => r.jobId));
}

export async function setBookmark(jobId: unknown, wanted: unknown) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (sessionReadFailed(error)) return { success: false, error: "Could not update bookmark" } as const;
    if (!user) return { success: false, error: "Not authenticated" } as const;
    if (typeof wanted !== "boolean") return { success: false, error: "Could not update bookmark" } as const;
    const where = bookmarkRemoval(user.id, jobId);
    if (!where) return { success: false, error: "Could not save this job." } as const;
    const models = prisma as unknown as { bookmark?: BookmarkModel };
    if (!models.bookmark) return { success: false, error: "Bookmarks are not enabled" } as const;
    if (!wanted) {
      await models.bookmark.deleteMany({ where });
      return { success: true, bookmarked: false } as const;
    }
    const existing = await models.bookmark.findUnique({ where: { userId_jobId: where } });
    if (existing) return { success: true, bookmarked: true } as const;
    const saved = await saveApprovedBookmark(user.id, where.jobId);
    if (saved) return { success: true, bookmarked: true } as const;
    const again = await models.bookmark.findUnique({ where: { userId_jobId: where } });
    if (again) return { success: true, bookmarked: true } as const;
    return { success: false, error: "Could not save this job." } as const;
  } catch {
    return { success: false, error: "Server error updating bookmark" } as const;
  }
}

// Explore, a job page and the labs board keep drawing when this read fails. Saved calls getSavedJobIds and shows Retry.
export async function getBookmarkedJobIds() {
  try {
    return (await getSavedJobIds()) ?? new Set<string>();
  } catch {
    return new Set<string>();
  }
}
