"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { saveOrSignOut } from "@/lib/auth/account";
import { chargeCodeRequest } from "@/lib/auth/codeLimits";
import { requesterOf } from "@/lib/auth/requester";
import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";

export async function requestLoginCode(address: string, captchaToken: string | undefined) {
  const parsed = z.string().trim().email().max(254).safeParse(address);
  if (!parsed.success || !z.string().min(1).max(2048).optional().safeParse(captchaToken).success) return false;
  const requester = requesterOf((await headers()).get("cf-connecting-ip"));
  try {
    await prisma.$transaction(tx => chargeCodeRequest(tx, requester, parsed.data));
  } catch {
    return false;
  }
  const client = await createClient();
  const { error } = await client.auth.signInWithOtp({ email: parsed.data, options: { captchaToken } });
  return !error;
}

export async function confirmLoginCode(address: string, code: string) {
  if (!z.string().trim().email().max(254).safeParse(address).success || !/^\d{8}$/.test(code)) return false;
  const client = await createClient();
  const { data, error } = await client.auth.verifyOtp({ email: address.trim(), token: code, type: "email" });
  if (error || !data.user || !data.session) return false;
  return saveOrSignOut(client, data.user, "Sign-in code");
}
