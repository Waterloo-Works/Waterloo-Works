// Names who asked for a sign-in code, from Cloudflare's CF-Connecting-IP.
// IPv6 counts by its /64 (first four groups). A phone usually holds one /64, but a home connection
// is usually given a /60 to /48, so one home can count as many requesters (256 for a /56).
// An IPv4 address written inside IPv6 counts as that IPv4 address.
export function requesterOf(ip: string | null): string {
  if (!ip) return "unknown";
  const v4 = ip.match(/(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4) return v4[1];
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left
    : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map(g => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

/** A requester as a plain IP address, its /64's first address for IPv6; nothing when the address is not known. */
export function requesterAddress(requester: string): string | undefined {
  return requester === "unknown" ? undefined : requester.replace(/\/64$/, "");
}
