"use server";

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

export async function confirmLoginCode(address: string, code: string) {
  if (!z.string().trim().email().max(254).safeParse(address).success || !/^\d{8}$/.test(code)) return false;
  const client = await createClient();
  const { data, error } = await client.auth.verifyOtp({ email: address.trim(), token: code, type: "email" });
  if (error || !data.user || !data.session) return false;
  return saveOrSignOut(client, data.user, "Sign-in code");
}
