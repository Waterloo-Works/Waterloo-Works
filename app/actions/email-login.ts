"use server";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { z } from "zod";
import { saveOrSignOut } from "@/lib/auth/account";
import { createClient } from "@/utils/supabase/server";

export async function requestLoginCode(address: string): Promise<"sent" | "limited" | "failed"> {
  const parsed = z.string().trim().email().max(254).safeParse(address);
  if (!parsed.success) return "failed";
  const client = await createClient();
  const { error } = await client.auth.signInWithOtp({ email: parsed.data });
  if (!error) return "sent";
  // Supabase Auth answers 429 for its own email limits and for the mail hook's limit.
  return error.status === 429 ? "limited" : "failed";
}

export async function confirmLoginCode(address: string, code: string): Promise<"signed-in" | "wrong" | "failed"> {
  if (!z.string().trim().email().max(254).safeParse(address).success || !/^\d{8}$/.test(code)) return "wrong";
  const client = await createClient();
  const { data, error } = await client.auth.verifyOtp({ email: address.trim(), token: code, type: "email" });
  // A dropped connection or a 502, 503 or 504 means Supabase Auth never checked the code, so the same digits can be tried again.
  if (isAuthRetryableFetchError(error)) return "failed";
  if (error || !data.user || !data.session) return "wrong";
  return (await saveOrSignOut(client, data.user, "Sign-in code")) ? "signed-in" : "wrong";
}
