// A full bucket plus its refills bounds any interval, including one that crosses midnight.
// Together the two site buckets admit at most 320 requests in an hour and 1,700 in 24 hours.
export const publicCodes = { burst: 200, refillSeconds: 90 };
export const returningCodes = { burst: 60, refillSeconds: 180 };
export const prefixCodes = { burst: 60, refillSeconds: 300 };
export const verificationEmailsPerDay = 80;

// requesterOf has already expanded and normalized the first four IPv6 groups.
// One allocation can contain 65,536 /64s; keep it from consuming the site burst.
export function allocationOf(requester: string) {
  if (!requester.endsWith("/64")) return undefined;
  return requester.split(":", 3).join(":") + "::/48";
}
