// A Turnstile token works once, so either the app or Supabase Auth checks it. Supabase Auth skips its own check for a
// request whose caller is the secret key, so the app checks exactly when it will send one (signInCall.ts). With either
// key missing the caller is the public key, and Supabase Auth checks the token if its captcha is on.
export function appCheckSecret(env: Record<string, string | undefined>): string | undefined {
  return env.SUPABASE_SECRET_KEY?.trim() ? env.TURNSTILE_SECRET_KEY?.trim() || undefined : undefined;
}

/** Asks Cloudflare whether a token is good. No clear yes counts as no. */
export async function tokenPasses(secret: string, token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const reply = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(10_000),
    });
    const result = await reply.json() as { success?: unknown; "error-codes"?: string[] };
    // A wrong secret refuses every sign-in code, which no visitor can tell from a failed check.
    if (result["error-codes"]?.some(code => code.endsWith("-secret"))) console.error("Turnstile refused TURNSTILE_SECRET_KEY");
    return result.success === true;
  } catch (err) {
    console.error("Turnstile check failed", err instanceof Error ? err.name : "unknown");
    return false;
  }
}
