"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { saveOrSignOut } from "@/lib/auth/account";
import { checkWithin, VERIFY_TIMEOUT_MS } from "@/lib/auth/codeCheck";
import { chargeCodeRequest, refundCodeRequest, ReserveRequired } from "@/lib/auth/codeLimits";
import { chargeOutcome } from "@/lib/auth/codeRequest";
import { requesterOf } from "@/lib/auth/requester";
import { createSignInClient } from "@/lib/auth/signInClient";
import { appCheckSecret, tokenPasses } from "@/lib/auth/turnstile";
import { sessionReadFailed } from "@/lib/jobs/sessionRead";
import { prisma } from "@/utils/prisma";
import { readSupabasePublicEnv } from "@/utils/supabase/env";

// Only explicit pre-send rejections qualify. A generic 429 or a lost response may follow a send.
const refusedBeforeSend = new Set([
  "over_email_send_rate_limit", "over_request_rate_limit", "captcha_failed", "email_provider_disabled",
  "signup_disabled", "otp_disabled", "email_address_invalid", "email_address_not_authorized",
  "user_banned", "validation_failed", "provider_disabled",
]);

async function currentRequester() {
  return requesterOf((await headers()).get("cf-connecting-ip"));
}

export async function requestLoginCode(address: string, captchaToken: string | undefined): Promise<"sent" | "limited" | "failed"> {
  const parsed = z.string().trim().email().max(254).safeParse(address);
  if (!parsed.success || !z.string().min(1).max(2048).optional().safeParse(captchaToken).success) return "failed";
  if (!readSupabasePublicEnv()) return "failed";
  const requester = await currentRequester();
  const checkSecret = appCheckSecret(process.env);
  // Before any charge, so a request without a solved check uses up nobody's limit, here or at Supabase Auth.
  if (checkSecret && !(await tokenPasses(checkSecret, captchaToken))) return "failed";
  const charge = (pool: "public" | "checked") =>
    prisma.$transaction(tx => chargeCodeRequest(tx, requester, parsed.data, pool));
  let checked = Boolean(checkSecret);
  let receipt: Awaited<ReturnType<typeof chargeCodeRequest>>;
  try {
    receipt = await charge("public");
  } catch (err) {
    if (!(err instanceof ReserveRequired)) return chargeOutcome(err);
    // The first transaction rolled back. Never hold its locks across Siteverify,
    // and never spend a token twice when the site already requires the check.
    if (!checked) {
      const reserveSecret = appCheckSecret(process.env, "reserve");
      if (!reserveSecret || !(await tokenPasses(reserveSecret, captchaToken))) return "limited";
      checked = true;
    }
    try {
      receipt = await charge("checked");
    } catch (reserveError) {
      return chargeOutcome(reserveError);
    }
  }
  // A token works once: after the app has spent it, Supabase Auth has to skip its own check.
  const client = await createSignInClient(requester, checked ? "secret" : "public");
  const { error } = await client.auth.signInWithOtp({ email: parsed.data, options: { captchaToken } });
  if (!error) return "sent";
  if (error.code && refusedBeforeSend.has(error.code)) {
    await prisma.$transaction(tx => refundCodeRequest(tx, receipt));
  }
  return error.status === 429 ? "limited" : "failed";
}

export async function verifyLoginCode(address: string, code: string): Promise<"signed-in" | "wrong" | "failed" | "setup-failed"> {
  if (!z.string().trim().email().max(254).safeParse(address).success || !/^\d{8}$/.test(code)) return "wrong";
  const checked = await checkWithin(VERIFY_TIMEOUT_MS, async signal => {
    const client = await createSignInClient(await currentRequester(), "secret", signal);
    const { data, error } = await client.auth.verifyOtp({ email: address.trim(), token: code, type: "email" });
    return { client, data, error };
  });
  if (!checked) return "failed";
  const { client, data, error } = checked;
  // A lost reply, a rate limit, a server error or a web page in place of data leaves the outcome unknown and says nothing
  // about the digits, so they stay for another try; Supabase Auth still decides whether that try is accepted.
  if (error?.status === 408 || sessionReadFailed(error)) return "failed";
  if (error || !data.user || !data.session) return "wrong";
  return (await saveOrSignOut(client, data.user, "Sign-in code")) ? "signed-in" : "setup-failed";
}
