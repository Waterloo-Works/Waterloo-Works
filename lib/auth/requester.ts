// Names who asked for a sign-in code, from Cloudflare's CF-Connecting-IP.
// One IPv6 subscriber usually holds a whole /64, so IPv6 counts by its first four groups;
// an IPv4 address written inside IPv6 counts as that IPv4 address.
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
