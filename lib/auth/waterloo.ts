// Any uwaterloo.ca mailbox counts, subdomains included (alumni., edu., department ones),
// because graduates and staff keep those addresses. The directory's campus proof in
// lib/directory/policy.ts is stricter on purpose: it wants a current student mailbox.
const waterlooDomain = /^(?:[a-z0-9-]+\.)*uwaterloo\.ca$/;

// A tag only: sign-in stays open to every address, since most people on the site are not from Waterloo.
export function isWaterlooEmail(address?: string | null) {
  const email = address?.trim().toLowerCase() ?? "";
  const at = email.lastIndexOf("@");
  return at > 0 && waterlooDomain.test(email.slice(at + 1));
}
