import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";
import { calculateCompletionScore, profileFields } from "@/lib/profile/profileFields";
import {
  deleteResumeServer, getResumePath, getResumeSignedUrlServer, publicProfile,
  uploadResumeServer, validateResumeFile,
} from "@/lib/profile/resume-upload-server";
import { parseResumeWithReducto } from "@/lib/resume/reducto-parser";
import { extractProfileWithOllama, validateExtractedData } from "@/lib/resume/ollama-extractor";

const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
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
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const form = await request.formData().catch(() => null);
    const file = form?.get("resume");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "A resume file is required" }, { status: 400 });
    }
    const validation = validateResumeFile(file);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const original = await prisma.userProfile.findUnique({ where: { userId: user.id } });
    const { path, fileName } = await uploadResumeServer(supabase, user.id, file);
    let profile;
    let parsed;
    try {
      parsed = await parseResume(file);
      const data = {
        ...parsed.extractedData,
        resumeUrl: path,
        resumeFileName: fileName,
        resumeUploadedAt: new Date(),
        resumeParsedAt: parsed.resumeText ? new Date() : null,
        resumeRawText: parsed.resumeText || null,
        resumeParsingError: parsed.parsingError,
      };
      const completionScore = calculateCompletionScore({ ...original, ...data });
      const update = { ...data, completionScore, isComplete: completionScore >= 80 };
      profile = original
        ? await prisma.userProfile.update({
            where: { id: original.id, updatedAt: original.updatedAt },
            data: update,
          })
        : await prisma.userProfile.create({ data: { userId: user.id, ...update } });
    } catch (error) {
      // An ambiguous database failure may have saved the path before disconnecting.
      // Only remove the upload after confirming that it is unreferenced.
      try {
        const saved = await prisma.userProfile.findUnique({
          where: { userId: user.id },
          select: { resumeUrl: true },
        });
        if (saved?.resumeUrl !== path) await deleteResumeServer(supabase, path);
      } catch {
        console.error("Could not clean up an interrupted resume upload");
      }
      if (typeof error === "object" && error && "code" in error &&
          (error.code === "P2025" || error.code === "P2002")) {
        return NextResponse.json({ error: "Profile changed. Please retry." }, { status: 409 });
      }
      throw error;
    }

    const previousPath = getResumePath(original?.resumeUrl ?? null, user.id);
    if (previousPath) {
      await deleteResumeServer(supabase, previousPath).catch(() => {
        console.error("Could not remove the replaced resume");
      });
    }
    return NextResponse.json({
      success: true,
      profile: publicProfile(profile),
      extractedData: parsed.extractedData,
      parsingError: parsed.parsingError,
      completionScore: profile.completionScore,
    }, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: "Failed to upload resume" }, { status: 500 });
  }
}

async function parseResume(file: File) {
  let resumeText: string;
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await parseResumeWithReducto(buffer, file.name);
    resumeText = result.text;
  } catch {
    return { resumeText: "", extractedData: null, parsingError: "Could not read the resume" };
  }

  if (!resumeText) return { resumeText, extractedData: null, parsingError: null };
  try {
    const rawData = await extractProfileWithOllama(resumeText);
    const extractedData = profileFields.parse(validateExtractedData(rawData));
    return { resumeText, extractedData, parsingError: null };
  } catch {
    return { resumeText, extractedData: null, parsingError: "Could not extract profile details" };
  }
}

export async function DELETE() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const profile = await prisma.userProfile.findUnique({ where: { userId: user.id } });
    if (!profile) return NextResponse.json({ error: "Profile not found" }, { status: 404 });

    const path = getResumePath(profile.resumeUrl, user.id);
    if (path) await deleteResumeServer(supabase, path);

    const completionScore = calculateCompletionScore({ ...profile, resumeUrl: null });
    const updated = await prisma.userProfile.updateMany({
      where: { id: profile.id, resumeUrl: profile.resumeUrl },
      data: {
        resumeUrl: null,
        resumeFileName: null,
        resumeUploadedAt: null,
        resumeRawText: null,
        resumeParsedAt: null,
        resumeParsingError: null,
        completionScore,
        isComplete: completionScore >= 80,
      },
    });
    if (!updated.count) {
      return NextResponse.json({ error: "Profile changed. Please retry." }, { status: 409 });
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete resume" }, { status: 500 });
  }
}
