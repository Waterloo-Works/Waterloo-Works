import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserProfile } from "@prisma/client";

export const resumeDownloadUrl = "/api/profile/resume";

export function getResumePath(value: string | null, userId: string): string | null {
  if (!value) return null;

  // Existing profiles may contain a Supabase signed URL instead of an object path.
  const legacyPrefix = "/storage/v1/object/sign/resumes/";
  let path = value;
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (!url.pathname.startsWith(legacyPrefix)) return null;
      path = decodeURIComponent(url.pathname.slice(legacyPrefix.length));
    } catch {
      return null;
    }
  }

  const [owner, fileName, extra] = path.split("/");
  return owner === userId && extra === undefined && /^\d+-[A-Za-z0-9._-]+$/.test(fileName ?? "")
    ? path
    : null;
}

export function publicProfile(profile: UserProfile) {
  const fields = { ...profile, resumeRawText: undefined, resumeParsingError: undefined };
  return {
    ...fields,
    resumeUrl: getResumePath(profile.resumeUrl, profile.userId) ? resumeDownloadUrl : null,
  };
}

export interface ResumeUploadResult {
  path: string;
  fileName: string;
}

export interface ResumeUploadOptions {
  maxSizeBytes?: number; // Default: 5MB
  allowedTypes?: string[];
}

const DEFAULT_OPTIONS: Required<ResumeUploadOptions> = {
  maxSizeBytes: 5 * 1024 * 1024, // 5MB
  allowedTypes: [
    "application/pdf",
    "application/msword", // .doc
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
  ],
};

/**
 * Validates a resume file before upload
 */
export function validateResumeFile(
  file: File,
  options: ResumeUploadOptions = {},
): { valid: boolean; error?: string } {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  // Check file size
  if (file.size > opts.maxSizeBytes) {
    return {
      valid: false,
      error: `File too large. Maximum size is ${opts.maxSizeBytes / 1024 / 1024}MB`,
    };
  }

  // Check file type
  if (!opts.allowedTypes.includes(file.type)) {
    return {
      valid: false,
      error: `Invalid file type. Allowed types: PDF, DOC, DOCX`,
    };
  }

  // Check filename
  if (!file.name || file.name.length > 255) {
    return {
      valid: false,
      error: "Invalid filename",
    };
  }

  return { valid: true };
}

/**
 * Upload a resume file to Supabase Storage (SERVER-SIDE VERSION)
 * Files are stored at: resumes/{userId}/{timestamp}-{filename}
 *
 * @param supabase - Authenticated Supabase client (from server)
 * @param userId - User ID
 * @param file - Resume file to upload
 * @param options - Upload options
 */
export async function uploadResumeServer(
  supabase: SupabaseClient,
  userId: string,
  file: File,
  options: ResumeUploadOptions = {},
): Promise<ResumeUploadResult> {
  // Validate file
  const validation = validateResumeFile(file, options);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // Create unique filename with timestamp
  const timestamp = Date.now();
  const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
  const path = `${userId}/${timestamp}-${crypto.randomUUID()}-${sanitizedFileName}`;

  // Upload to Supabase Storage
  const { data, error } = await supabase.storage.from("resumes").upload(path, file, {
    cacheControl: "60",
    upsert: false, // Don't overwrite existing files
  });

  if (error) {
    throw new Error(`Upload failed: ${error.message}`);
  }

  return {
    path: data.path,
    fileName: file.name,
  };
}

/**
 * Delete a resume file from Supabase Storage (SERVER-SIDE VERSION)
 */
export async function deleteResumeServer(supabase: SupabaseClient, path: string): Promise<void> {
  const { error } = await supabase.storage.from("resumes").remove([path]);

  if (error) {
    throw new Error(`Delete failed: ${error.message}`);
  }
}

/**
 * Get a new signed URL for an existing resume (SERVER-SIDE VERSION)
 */
export async function getResumeSignedUrlServer(
  supabase: SupabaseClient,
  path: string,
  expiresIn = 60,
): Promise<string> {
  const { data, error } = await supabase.storage
    .from("resumes")
    .createSignedUrl(path, expiresIn, { download: true });

  if (error || !data?.signedUrl) {
    throw new Error("Failed to generate signed URL");
  }

  return data.signedUrl;
}
