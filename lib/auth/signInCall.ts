/**
 * The key and extra headers for a sign-in call to Supabase Auth that counts under the visitor's address.
 *
 * Supabase Auth limits code checks and code requests per calling address. The sign-in page calls it from the Worker,
 * so without a forwarded address everyone shares one limit and one stranger can use it up. It believes
 * Sb-Forwarded-For only beside a secret API key, and only while the project's IP address forwarding is on.
 *
 * With the secret key as caller, Supabase Auth skips its captcha: a code request may do that only after the app has
 * checked its Turnstile token. With the public key as caller, Supabase Auth's own captcha setting decides.
 */
export function signInCall(publicKey: string, secretKey: string | undefined, address: string | undefined, caller: "public" | "secret") {
  const unforwarded: { key: string; headers: Record<string, string> } = { key: publicKey, headers: {} };
  if (!secretKey) return unforwarded;
  const forwarded: Record<string, string> = address ? { "Sb-Forwarded-For": address } : {};
  if (caller === "secret") return { key: secretKey, headers: forwarded };
  // Supabase's gateway passes only a JWT on as the caller. Beside a secret API key, a publishable key would be refused
  // or replaced by the secret key's admin role, and then a captcha switched on later would be skipped unseen.
  if (publicKey.startsWith("sb_")) return unforwarded;
  // supabase-js sends its key as both apikey and Authorization. This replaces the first, and only in this exact case.
  return { key: publicKey, headers: { ...forwarded, apikey: secretKey } };
}
