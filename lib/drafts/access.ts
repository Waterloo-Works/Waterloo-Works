import "server-only";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";
import { authorize, type Access } from "./policy";

// Draft pages read the live directory. Keep their entire data path read-only.
// `account` tells one signed-in user's editor from the next one's.
export async function draftAccess(): Promise<Access & { account?: string }> {
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user || user.is_anonymous) return { role: "guest" };
  const [account, employers] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { isAdmin: true } }),
    prisma.company.findMany({ select: { name: true, website: true, careersUrl: true } }),
  ]);
  return { ...authorize(user, account?.isAdmin === true, employers), account: user.id };
}
