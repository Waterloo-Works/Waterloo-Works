import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";
import { saveResume } from "@/lib/profile/saveResume";
import { getResumePath, getResumeSignedUrlServer } from "@/lib/profile/resume-upload-server";
const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const profile = await prisma.userProfile.findUnique({
      where: { userId: user.id },
      select: { resumeUrl: true },
    });
    const path = getResumePath(profile?.resumeUrl ?? null, user.id);
    if (!path) return NextResponse.json({ error: "No resume found" }, { status: 404 });

    const url = await getResumeSignedUrlServer(supabase, path);
    return NextResponse.redirect(url, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: "Failed to open resume" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return await saveResume(request, user.id, supabase, prisma.userProfile);
  } catch {
    return NextResponse.json({ error: "Could not save profile. Try again." }, { status: 500 });
  }
}
