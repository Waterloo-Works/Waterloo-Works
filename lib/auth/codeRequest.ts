// Supabase starts a code's lifetime while handling the request. The countdown
// starts immediately before that request, after Turnstile returns: starting it
// during the check would hide the field while the code is still valid.
export const CODE_LIFETIME_MS = 10 * 60 * 1000;

export const CODE_LIMITS = { network: 20, pair: 3, address: 10 } as const;

export function codeBuckets(requester: string, address: string) {
  const to = address.toLowerCase();
  return [
    ["code-ip:" + requester, CODE_LIMITS.network],
    ["code-pair:" + requester + " " + to, CODE_LIMITS.pair],
    ["code-to:" + to, CODE_LIMITS.address],
  ] as const;
}

export function chargeOutcome(err: unknown): "limited" | "failed" {
  return err instanceof Error && err.message === "RATE_LIMIT" ? "limited" : "failed";
}

export function refusalMessage(result: "limited" | "failed") {
  return result === "limited" ? "Too many codes. Try again later." : "Couldn't send a code. Try again.";
}

// The sign-in page leaves a short-lived pass for the address it asks a code for, and the mail hook spends it.
// It names an address, not one request. Other mail must not spend it.
export function signInPassCovers(action: string) {
  return action === "signup" || action === "magiclink";
}

// An invitation needs admin credentials, so a stranger cannot use it to drain the shared allowance.
export function sharedAllowanceCovers(action: string) {
  return action === "invite";
}

export async function requestAfterCheck<T>(
  token: () => Promise<T>,
  now: () => number,
  request: (captcha: T) => Promise<"sent" | "limited" | "failed">,
) {
  const captcha = await token();
  const sentAt = now();
  const result = await request(captcha);
  return { sentAt, result, expiresAt: result === "sent" ? sentAt + CODE_LIFETIME_MS : undefined };
}
