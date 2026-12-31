import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";
import { calculateCompletionScore, profileFieldError, profileFields } from "@/lib/profile/profileFields";
import { deleteResumeServer, getResumePath, publicProfile } from "@/lib/profile/resume-upload-server";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const profile = await prisma.userProfile.findUnique({ where: { userId: user.id } });
    if (!profile) return NextResponse.json({ error: "Profile not found" }, { status: 404 });

    return NextResponse.json(publicProfile(profile), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    console.error("Error fetching profile:");
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return saveProfile(request, true);
}

export async function PATCH(request: NextRequest) {
  return saveProfile(request, false);
}

async function saveProfile(request: NextRequest, allowCreate: boolean) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const fields = profileFields.safeParse(await request.json().catch(() => null));
    if (!fields.success) {
      return NextResponse.json(profileFieldError(fields.error), { status: 400 });
    }

    const existing = await prisma.userProfile.findUnique({ where: { userId: user.id } });
    if (!existing && !allowCreate) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const revision = request.headers.get("x-profile-revision");
    if (revision && revision !== (existing?.updatedAt.toISOString() ?? "new")) {
      return NextResponse.json({ error: "Your profile changed. Reload before saving." }, { status: 409 });
    }

    const completionScore = calculateCompletionScore({ ...existing, ...fields.data });
    const data = { ...fields.data, completionScore, isComplete: completionScore >= 80 };
    const profile = existing
      ? await prisma.userProfile.update({ where: { userId: user.id, updatedAt: existing.updatedAt }, data })
      : await prisma.userProfile.create({ data: { userId: user.id, ...data } });

    return NextResponse.json(publicProfile(profile), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      (error.code === "P2025" || error.code === "P2002")
    ) {
      return NextResponse.json({ error: "Profile changed. Please retry." }, { status: 409 });
    }
    console.error("Error saving profile:");
    return NextResponse.json({ error: "Failed to save profile" }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const profile = await prisma.userProfile.findUnique({ where: { userId: user.id } });
    if (!profile) return NextResponse.json({ success: true });

    const path = getResumePath(profile.resumeUrl, user.id);

    const deleted = await prisma.userProfile.deleteMany({
      where: { userId: user.id, updatedAt: profile.updatedAt },
    });
    if (!deleted.count) {
      return NextResponse.json({ error: "Profile changed. Please retry." }, { status: 409 });
    }
    if (path) await deleteResumeServer(supabase, path);
    return NextResponse.json({ success: true });
  } catch {
    console.error("Error deleting profile:");
    return NextResponse.json({ error: "Failed to delete profile" }, { status: 500 });
  }
}
