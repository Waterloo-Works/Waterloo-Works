import { getCloudflareContext } from "@opennextjs/cloudflare";
import { Webhook } from "standardwebhooks";
import { redeemPass } from "@/lib/auth/codeLimits";
import { sharedAllowanceCovers, signInPassCovers } from "@/lib/auth/codeRequest";
import { authAction, authMessages } from "@/lib/auth/mail";
import { mailFailureLog, type MailStep } from "@/lib/auth/mailFailure";
import { prisma } from "@/utils/prisma";
import { charge, chargeVerificationEmail, clearExpiredMailLimits } from "@/lib/directory/server";

// Supabase Auth reports a hook's bare 429 to the sign-in page as a 500; an error body's http_code reaches it as is.
const refused = () => Response.json({ error: { http_code: 429, message: "Please try again later." } });

type Mail = ReturnType<typeof authMessages>[number];
type Bindings = {
  AUTH_MAIL_HOOK?: string;
  VERIFICATION_EMAIL?: { send: (mail: Mail) => Promise<unknown> };
};

function configurationFailure() {
  console.error(mailFailureLog("configuration"));
  return new Response(null, { status: 503 });
}

export async function POST(request: Request) {
  const env = getCloudflareContext().env as Bindings;
  const sender = env.VERIFICATION_EMAIL;
  if (!env.AUTH_MAIL_HOOK || !sender) return configurationFailure();
  if (Number(request.headers.get("content-length")) > 65536) return new Response(null, { status: 413 });
  let hook;
  try {
    hook = new Webhook(env.AUTH_MAIL_HOOK.replace(/^v1,/, ""));
  } catch {
    return configurationFailure();
  }
  let body;
  try {
    body = hook.verify(await request.text(), Object.fromEntries(request.headers.entries()));
  } catch {
    return new Response(null, { status: 401 });
  }
  let step: MailStep = "prepare";
  try {
    const action = authAction(body);
    // Anyone can ask Supabase Auth for mail with the public key, so refusals must cost no database write.
    if (!signInPassCovers(action) && !sharedAllowanceCovers(action)) return refused();
    const messages = authMessages(body);
    step = "limits";
    await prisma.$transaction(async tx => {
      // Before the replay charge: a missing pass then rolls back a transaction that wrote nothing.
      if (signInPassCovers(action))
        for (const item of messages)
          if (!(await redeemPass(tx, item.to))) throw new Error("RATE_LIMIT");
      await charge(tx, "hook:" + request.headers.get("webhook-id"), 1, 600);
      if (sharedAllowanceCovers(action))
        for (const item of messages) {
          await charge(tx, "auth:" + item.to.toLowerCase(), 5, 3600);
          await chargeVerificationEmail(tx);
        }
      await clearExpiredMailLimits(tx);
    });
    step = "send";
    await Promise.all(messages.map(item => sender.send(item)));
    return Response.json({});
  } catch (err) {
    if (err instanceof Error && err.message === "RATE_LIMIT") return refused();
    console.error(mailFailureLog(step, err));
    return Response.json({ error: { message: "Email delivery failed." } }, { status: 500 });
  }
}
