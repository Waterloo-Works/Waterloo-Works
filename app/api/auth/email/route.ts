import { getCloudflareContext } from "@opennextjs/cloudflare";
import { Webhook } from "standardwebhooks";
import { redeemPass } from "@/lib/auth/codeLimits";
import { authMessages } from "@/lib/auth/mail";
import { prisma } from "@/utils/prisma";
import { charge } from "@/lib/directory/server";

type Mail = ReturnType<typeof authMessages>[number];
type Bindings = {
  AUTH_MAIL_HOOK?: string;
  VERIFICATION_EMAIL?: { send: (mail: Mail) => Promise<unknown> };
};

export async function POST(request: Request) {
  const env = getCloudflareContext().env as Bindings;
  const sender = env.VERIFICATION_EMAIL;
  if (!env.AUTH_MAIL_HOOK || !sender) return new Response(null, { status: 503 });
  if (Number(request.headers.get("content-length")) > 65536) return new Response(null, { status: 413 });
  let body;
  try {
    const hook = new Webhook(env.AUTH_MAIL_HOOK.replace(/^v1,/, ""));
    body = hook.verify(await request.text(), Object.fromEntries(request.headers.entries()));
  } catch {
    return new Response(null, { status: 401 });
  }
  try {
    const messages = authMessages(body);
    await prisma.$transaction(async tx => {
      await charge(tx, "hook:" + request.headers.get("webhook-id"), 1, 600);
      for (const item of messages) {
        if (await redeemPass(tx, item.to)) continue;
        await charge(tx, "auth:" + item.to.toLowerCase(), 5, 3600);
        await charge(tx, "site:verification", 80, 86400);
      }
      await tx.mailLimit.deleteMany({ where: { expires: { lt: new Date() } } });
    });
    await Promise.all(messages.map(item => sender.send(item)));
    return Response.json({});
  } catch (err) {
    const limited = err instanceof Error && err.message === "RATE_LIMIT";
    return Response.json({ error: { message: limited ? "Please try again later." : "Email delivery failed." } },
      { status: limited ? 429 : 500 });
  }
}
