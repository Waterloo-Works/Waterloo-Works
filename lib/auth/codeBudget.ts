// A full bucket plus its refills bounds any interval, including one that crosses midnight.
// Together the two site buckets admit at most 320 requests in an hour and 1,700 in 24 hours.
export const publicCodes = { burst: 200, refillSeconds: 90 };
export const checkedCodes = { burst: 60, refillSeconds: 180 };
export const prefixCodes = { burst: 60, refillSeconds: 300 };
export const verificationEmailsPerDay = 80;
// One directory account is charged this before the shared day, so it cannot empty that bucket.
export const verificationEmailsPerAccountPerDay = 8;

// Count the request just admitted. On a quiet site a large network can use the first
// half of the public burst, but below half its own allowance must have room too.
export function publicSlotAllowed(debtSeconds: number | undefined, prefixAvailable: boolean) {
  const half = publicCodes.burst * publicCodes.refillSeconds / 2;
  return debtSeconds !== undefined && (prefixAvailable || debtSeconds <= half);
}

// requesterOf has already expanded and normalized the first four IPv6 groups.
// One allocation can contain 65,536 /64s; keep it from consuming the site burst.
export function allocationOf(requester: string) {
  if (!requester.endsWith("/64")) return undefined;
  return requester.split(":", 3).join(":") + "::/48";
}
