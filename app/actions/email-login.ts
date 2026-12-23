"use server";

import { z } from "zod";
import { saveAccount } from "@/lib/auth/account";
import { createClient } from "@/utils/supabase/server";

export async function requestLoginCode(address: string) {
  const parsed = z.string().trim().email().max(254).safeParse(address);
  if (!parsed.success) return false;
  const client = await createClient();
  const { error } = await client.auth.signInWithOtp({ email: parsed.data });
  return !error;
}

export async function confirmLoginCode(address: string, code: string) {
  if (!z.string().trim().email().max(254).safeParse(address).success || !/^\d{8}$/.test(code)) return false;
  const client = await createClient();
  const { data, error } = await client.auth.verifyOtp({ email: address.trim(), token: code, type: "email" });
  if (error || !data.user || !data.session) return false;
  try {
    await saveAccount(data.user);
    return true;
  } catch {
    await client.auth.signOut({ scope: "local" });
    return false;
  }
}
