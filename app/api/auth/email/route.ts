import { getCloudflareContext } from "@opennextjs/cloudflare";
import { Webhook } from "standardwebhooks";
import { redeemPass } from "@/lib/auth/codeLimits";
import { sharedAllowanceCovers, signInPassCovers } from "@/lib/auth/codeRequest";
import { authAction, authMessages } from "@/lib/auth/mail";
import { prisma } from "@/utils/prisma";
import { charge, chargeVerificationEmail, clearExpiredMailLimits } from "@/lib/directory/server";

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
    const action = authAction(body);
    await prisma.$transaction(async tx => {
      await charge(tx, "hook:" + request.headers.get("webhook-id"), 1, 600);
      for (const item of messages) {
        if (signInPassCovers(action) && await redeemPass(tx, item.to)) continue;
        // Anyone can ask Supabase Auth for mail with the public key, so without the page's pass
        // there is nothing to charge: the shared allowance also carries directory verification.
        if (!sharedAllowanceCovers(action)) throw new Error("RATE_LIMIT");
        await charge(tx, "auth:" + item.to.toLowerCase(), 5, 3600);
        await chargeVerificationEmail(tx);
      }
      await clearExpiredMailLimits(tx);
    });
    await Promise.all(messages.map(item => sender.send(item)));
    return Response.json({});
  } catch (err) {
    // Supabase Auth reports a hook's bare 429 to the sign-in page as a 500; an error body's http_code reaches it as is.
    if (err instanceof Error && err.message === "RATE_LIMIT")
      return Response.json({ error: { http_code: 429, message: "Please try again later." } });
    return Response.json({ error: { message: "Email delivery failed." } }, { status: 500 });
  }
}
