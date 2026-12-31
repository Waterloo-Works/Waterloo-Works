import { z } from "zod";

const address = z.string().email().max(254);
const payload = z.object({
  user: z.object({ email: address, new_email: z.string().nullish() }),
  email_data: z.object({
    email_action_type: z.string(), token: z.string().nullish(), token_hash: z.string().nullish(),
    token_new: z.string().nullish(), token_hash_new: z.string().nullish(), old_email: z.string().nullish(),
  }),
});

// Construct destinations locally. A redirect URL or profile field must never control the email body.
export function authAction(input: unknown) {
  return payload.parse(input).email_data.email_action_type;
}

export function authMessages(input: unknown) {
  const { user, email_data: data } = payload.parse(input);
  const type = data.email_action_type;
  const from = "login@verify.waterloo.app";
  const footer = "\n\nIf you did not request this, ignore this email. Never share a code with anyone.";
  const message = (to: string, subject: string, text: string) =>
    ({ from, to: address.parse(to), subject, text: text + footer });
  function link(hash?: string | null) {
    if (!hash) throw new Error("Missing confirmation");
    const url = new URL("https://waterloo.app/auth/confirm");
    url.searchParams.set("type", type);
    // Keep the address and one-time token out of the initial request and its referrers.
    if (type === "invite" || type === "recovery") {
      url.hash = new URLSearchParams({ email: user.email, token_hash: hash }).toString();
    } else url.searchParams.set("token_hash", hash);
    return url.href;
  }
  if (type === "email_change") {
    const next = message(user.new_email ?? "", "Confirm your new Waterloo.app email", link(data.token_hash));
    return data.token_hash_new
      ? [message(user.email, "Approve your Waterloo.app email change", link(data.token_hash_new)), next]
      : [next];
  }
  if (type === "recovery") return [message(user.email, "Your Waterloo.app sign-in link", "Sign in at " + link(data.token_hash))];
  if (type === "invite") return [message(user.email, "Your Waterloo.app invitation", "Accept your invitation at " + link(data.token_hash))];
  if (["signup", "magiclink", "reauthentication"].includes(type)) {
    const code = z.string().regex(/^\d{6,10}$/).parse(data.token);
    return [message(user.email, "Your Waterloo.app verification code",
      "Your Waterloo.app code is " + code + ". Enter it only on waterloo.app. It expires in 10 minutes.")];
  }
  const to = type === "email_changed_notification" && data.old_email ? data.old_email : user.email;
  if (!type.endsWith("_notification")) throw new Error("Unsupported message");
  return [message(to, "Waterloo.app account security update", "Your sign-in settings changed. If you did not make this change, review your account immediately at https://waterloo.app/login.")];
}
