"use server";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { z } from "zod";
import { saveOrSignOut } from "@/lib/auth/account";
import { chargeCodeRequest } from "@/lib/auth/codeLimits";
import { requesterOf } from "@/lib/auth/requester";
import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";

export async function requestLoginCode(address: string, captchaToken: string | undefined): Promise<"sent" | "limited" | "failed"> {
  const parsed = z.string().trim().email().max(254).safeParse(address);
  if (!parsed.success || !z.string().min(1).max(2048).optional().safeParse(captchaToken).success) return "failed";
  const requester = requesterOf((await headers()).get("cf-connecting-ip"));
  try {
    await prisma.$transaction(tx => chargeCodeRequest(tx, requester, parsed.data));
  } catch (err) {
    return err instanceof Error && err.message === "RATE_LIMIT" ? "limited" : "failed";
  }
  const client = await createClient();
  const { error } = await client.auth.signInWithOtp({ email: parsed.data, options: { captchaToken } });
  if (!error) return "sent";
  // Supabase Auth answers 429 for its own email limits and for the mail hook's limit.
  return error.status === 429 ? "limited" : "failed";
}

export async function confirmLoginCode(address: string, code: string): Promise<"signed-in" | "wrong" | "failed"> {
  if (!z.string().trim().email().max(254).safeParse(address).success || !/^\d{8}$/.test(code)) return "wrong";
  const client = await createClient();
  const { data, error } = await client.auth.verifyOtp({ email: address.trim(), token: code, type: "email" });
  // A lost reply, a rate limit or a server error leaves the outcome unknown and says nothing about the digits, so they
  // stay for another try; Supabase Auth still decides whether that try is accepted.
  if (error && (isAuthRetryableFetchError(error) || error.status === 429 || (error.status ?? 0) >= 500)) return "failed";
  if (error || !data.user || !data.session) return "wrong";
  return (await saveOrSignOut(client, data.user, "Sign-in code")) ? "signed-in" : "wrong";
}
