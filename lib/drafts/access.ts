import "server-only";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";
import { authorize, type Access } from "./policy";

// The preview uses the live directory. Keep its entire draft data path read-only.
export async function draftAccess(): Promise<Access> {
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user || user.is_anonymous) return { role: "guest" };
  const [account, employers] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { isAdmin: true } }),
    prisma.company.findMany({ select: { name: true, website: true, careersUrl: true } }),
  ]);
  return authorize(user, account?.isAdmin === true, employers);
}
