"use server";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { saveOrSignOut } from "@/lib/auth/account";
import { chargeCodeRequest, issueReceipt, receiptCookie, receiptSeconds } from "@/lib/auth/codeLimits";
import { chargeOutcome } from "@/lib/auth/codeRequest";
import { requesterOf } from "@/lib/auth/requester";
import { createSignInClient } from "@/lib/auth/signInClient";
import { appCheckSecret, tokenPasses } from "@/lib/auth/turnstile";
import { prisma } from "@/utils/prisma";

async function currentRequester() {
  return requesterOf((await headers()).get("cf-connecting-ip"));
}

export async function requestLoginCode(address: string, captchaToken: string | undefined): Promise<"sent" | "limited" | "failed"> {
  const parsed = z.string().trim().email().max(254).safeParse(address);
  if (!parsed.success || !z.string().min(1).max(2048).optional().safeParse(captchaToken).success) return "failed";
  const requester = await currentRequester();
  const checkSecret = appCheckSecret(process.env);
  // Before any charge, so a request without a solved check uses up nobody's limit, here or at Supabase Auth.
  if (checkSecret && !(await tokenPasses(checkSecret, captchaToken))) return "failed";
  try {
    const receipt = (await cookies()).get(receiptCookie)?.value;
    await prisma.$transaction(tx => chargeCodeRequest(tx, requester, parsed.data, receipt));
  } catch (err) {
    return chargeOutcome(err);
  }
  // A token works once: after the app has spent it, Supabase Auth has to skip its own check.
  const client = await createSignInClient(requester, checkSecret ? "secret" : "public");
  const { error } = await client.auth.signInWithOtp({ email: parsed.data, options: { captchaToken } });
  if (!error) return "sent";
  // Supabase Auth answers 429 for its own email limits and for the mail hook's limit.
  return error.status === 429 ? "limited" : "failed";
}

export async function confirmLoginCode(address: string, code: string): Promise<"signed-in" | "wrong" | "failed"> {
  if (!z.string().trim().email().max(254).safeParse(address).success || !/^\d{8}$/.test(code)) return "wrong";
  const client = await createSignInClient(await currentRequester(), "secret");
  const { data, error } = await client.auth.verifyOtp({ email: address.trim(), token: code, type: "email" });
  // A lost reply, a rate limit or a server error leaves the outcome unknown and says nothing about the digits, so they
  // stay for another try; Supabase Auth still decides whether that try is accepted.
  if (error && (isAuthRetryableFetchError(error) || error.status === 429 || (error.status ?? 0) >= 500)) return "failed";
  if (error || !data.user || !data.session) return "wrong";
  if (!(await saveOrSignOut(client, data.user, "Sign-in code"))) return "wrong";
  if (data.user.email) {
    try {
      const receipt = await issueReceipt(prisma, data.user.email);
      (await cookies()).set(receiptCookie, receipt, {
        httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: receiptSeconds,
      });
    } catch (err) {
      // Failing to reserve a future email must not undo a successful sign-in.
      console.error("Could not save sign-in receipt", err instanceof Error ? err.name : "unknown");
    }
  }
  return "signed-in";
}
