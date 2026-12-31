"use server";

import { randomInt } from "node:crypto";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { revalidatePath } from "next/cache";
import { prisma } from "@/utils/prisma";
import { mailFailureLog, type MailStep } from "@/lib/auth/mailFailure";
import { mailbox, publicCard, eligible } from "@/lib/directory/policy";
import { charge, chargeVerificationEmail, clearExpiredMailLimits, hash, viewer } from "@/lib/directory/server";

type Result = { ok: boolean; message: string };
type Sender = { send: (message: { from: string; to: string; subject: string; text: string }) => Promise<unknown> };
const fail = (message: string): Result => ({ ok: false, message });
const done = (message: string): Result => ({ ok: true, message });
const logMailFailure = (step: MailStep, error?: unknown) =>
  console.error(mailFailureLog(step, error, "directory_mail_failed"));
const signIn = fail("Sign in to manage your directory card.");
const codeHash = (id: string, slot: string, address: string, code: string) =>
  hash(JSON.stringify([id, slot, address, code]));

export async function sendProof(slot: string, address: string): Promise<Result> {
  const userId = await viewer();
  if (!userId) return signIn;
  const parsed = mailbox.safeParse({ slot, address });
  if (!parsed.success) return fail(slot === "campus" ? "Enter a Waterloo email address." : "Use a non-Waterloo email address.");
  const email = parsed.data.address;
  const env = getCloudflareContext().env as { VERIFICATION_EMAIL?: Sender };
  if (!env.VERIFICATION_EMAIL) {
    logMailFailure("configuration");
    return fail("Email delivery is not configured yet.");
  }
  const code = String(randomInt(10000000, 100000000));
  const digest = codeHash(userId, slot, email, code);
  const expires = new Date(Date.now() + 10 * 60_000);
  try {
    await prisma.$transaction(async tx => {
      await charge(tx, "cooldown:" + userId + slot, 1, 60);
      await charge(tx, "user:" + userId, 8, 3600);
      await charge(tx, "address:" + email, 4, 3600);
      await chargeVerificationEmail(tx);
      await tx.emailProof.deleteMany({ where: { expires: { lt: new Date() } } });
      await clearExpiredMailLimits(tx);
      await tx.emailProof.upsert({
        where: { userId_slot: { userId, slot } },
        create: { userId, slot, address: email, digest, expires },
        update: { address: email, digest, expires, attempts: 0 },
      });
    });
  } catch (e) {
    if (e instanceof Error && e.message === "RATE_LIMIT")
      return fail("Please wait before requesting another code. Repeated requests are limited.");
    logMailFailure("limits", e);
    return fail("Could not request a code. Please try again.");
  }

  try {
    await env.VERIFICATION_EMAIL.send({
      from: "directory@verify.waterloo.app", to: email, subject: "Verify your email for Waterloo.app",
      text: "Your Waterloo.app directory verification code is " + code +
        ". It expires in 10 minutes. Enter it only on waterloo.app/directory. If you did not request a code, ignore this message.",
    });
    return done("Check your inbox for an eight-digit code. It expires in 10 minutes.");
  } catch (e) {
    // Log before the cleanup: if the database fails too, the send failure is still recorded.
    logMailFailure("send", e);
    await prisma.emailProof.deleteMany({ where: { userId, slot, digest } });
    return fail("Delivery failed. Check your address and try again in a minute.");
  }
}

export async function confirmProof(slot: string, address: string, code: string): Promise<Result> {
  const userId = await viewer();
  if (!userId) return signIn;
  const parsed = mailbox.safeParse({ slot, address });
  const invalid = fail("That code is incorrect, expired or already used. Request a new code after five attempts.");
  if (!parsed.success || typeof code !== "string" || !/^\d{8}$/.test(code)) return invalid;
  const email = parsed.data.address;
  const digest = codeHash(userId, slot, email, code);
  try {
    const ok = await prisma.$transaction(async tx => {
      const where = { userId, slot, address: email, expires: { gt: new Date() }, attempts: { lt: 5 } };
      // Atomically consume a matching proof, or charge one failed attempt.
      const consumed = await tx.emailProof.deleteMany({ where: { ...where, digest } });
      if (!consumed.count) {
        await tx.emailProof.updateMany({ where, data: { attempts: { increment: 1 } } });
        return false;
      }
      const change = slot === "campus" ? { campus: email } : { other: email };
      await tx.directoryMember.upsert({
        where: { userId }, create: { userId, ...change }, update: { ...change, listed: false },
      });
      return true;
    });
    if (!ok) return invalid;
    revalidatePath("/directory");
    return done("Verified. Your card stays private until you publish it.");
  } catch {
    return fail("Unable to link that address. Check whether you already used it with another account.");
  }
}

export async function publishCard(input: unknown): Promise<Result> {
  const userId = await viewer();
  if (!userId) return signIn;
  const card = publicCard.safeParse(input);
  if (!card.success) return fail("Use a name without email addresses and a valid LinkedIn profile URL or leave the link blank.");
  const row = await prisma.directoryMember.findUnique({ where: { userId } });
  if (!eligible(row) || !row) return fail("Verify both email addresses first.");
  const saved = await prisma.directoryMember.updateMany({
    where: { userId, campus: row.campus, other: row.other },
    data: { ...card.data, listed: true },
  });
  if (!saved.count) return fail("Your verification changed. Refresh and check your addresses.");
  revalidatePath("/directory");
  return done("Your directory card is public.");
}

export async function hideCard(): Promise<Result> {
  const userId = await viewer();
  if (!userId) return signIn;
  await prisma.directoryMember.updateMany({ where: { userId }, data: { listed: false } });
  revalidatePath("/directory");
  return done("Your card is hidden.");
}
