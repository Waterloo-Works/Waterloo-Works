// A token works once. Only a Worker that can call Auth as the secret key can spend
// it here instead of at Supabase. The reserve key must not enable the mandatory check.
export function appCheckSecret(env: Record<string, string | undefined>, mode: "required" | "reserve" = "required") {
  if (!env.SUPABASE_SECRET_KEY?.trim()) return undefined;
  const secret = mode === "reserve" ? env.TURNSTILE_RESERVE_SECRET_KEY : env.TURNSTILE_SECRET_KEY;
  return secret?.trim() || undefined;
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
    // A wrong secret looks like a failed check to the visitor.
    if (result["error-codes"]?.some(code => code.endsWith("-secret"))) console.error("Turnstile refused the configured widget secret");
    return result.success === true;
  } catch (err) {
    console.error("Turnstile check failed", err instanceof Error ? err.name : "unknown");
    return false;
  }
}
