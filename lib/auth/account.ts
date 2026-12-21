import { prisma } from "@/utils/prisma";
import { provisionOAuthUser, type OAuthUser } from "./provision-user";

export async function saveAccount(user: OAuthUser) {
  await provisionOAuthUser(user, async account => {
    await prisma.$transaction(async tx => {
      await tx.user.upsert({
        where: { id: account.id }, create: account, update: { email: account.email },
      });
      await tx.userProfile.upsert({
        where: { userId: account.id }, create: { userId: account.id }, update: {},
      });
    });
  });
}
