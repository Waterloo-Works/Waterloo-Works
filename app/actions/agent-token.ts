"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { hash, viewer } from "@/lib/directory/server";
import { prisma } from "@/utils/prisma";

export async function createListingToken() {
  const userId = await viewer();
  if (!userId) throw new Error("Sign in first");
  const token = "ww_submit_" + randomBytes(32).toString("hex");
  const data = { digest: hash(token), expires: new Date(Date.now() + 30 * 86400_000) };
  await prisma.listingToken.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  revalidatePath("/agents");
  return token;
}

export async function revokeListingToken() {
  const userId = await viewer();
  if (!userId) throw new Error("Sign in first");
  await prisma.listingToken.deleteMany({ where: { userId } });
  revalidatePath("/agents");
}
