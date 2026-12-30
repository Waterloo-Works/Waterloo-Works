import type { CookieOptions } from "@supabase/ssr";
import { requesterAddress, requesterOf } from "../../lib/auth/requester.ts";
import { isSessionRefresh } from "./refresh.ts";

type Cookies = {
  getAll(): { name: string; value: string }[];
  setAll(list: { name: string; value: string; options: CookieOptions }[]): void;
  /** Empties these cookies for the rest of this request, without telling the browser. */
  hide?(names: string[]): void;
};

// The calls Supabase Auth limits per address: session refreshes, Google sign-in exchanges, and emailed codes and links.
// Only these get the secret key here: it also skips Supabase's captcha and the access rules on its data.
function limitedPerAddress(url: URL) {
  return isSessionRefresh(url) || url.pathname === "/auth/v1/verify" ||
    url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "pkce";
}

/**
 * How a server-side Supabase client acts for the visitor at this address.
 *
 * The Worker calls Supabase Auth for everyone, so without a forwarded address all visitors share its limits and one of
 * them can use them up. Supabase Auth believes Sb-Forwarded-For only with a secret key, and only while the project's
 * IP address forwarding is on.
 */
export function visitorAuth(ip: string | null) {
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  const address = requesterAddress(requesterOf(ip));
  let refused = false;

  const visitorFetch: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    let request = init;
    if (secretKey && address && limitedPerAddress(url)) {
      const headers = new Headers(init?.headers);
      headers.set("apikey", secretKey);
      headers.set("Authorization", `Bearer ${secretKey}`);
      headers.set("Sb-Forwarded-For", address);
      request = { ...init, headers };
    }
    const reply = await fetch(input, request);
    if (isSessionRefresh(url)) refused = reply.status === 429;
    return reply;
  };

  return {
    fetch: visitorFetch,
    // supabase-js removes the saved session when its refresh is answered 429. The refresh token is still good, so the
    // browser keeps it and the next request tries again. This request hides it, or each later client would try again
    // too. The names stay, because signing out clears the cookies it finds, and so does the code verifier, which a
    // Google sign-in finishing in this request needs.
    cookies: ({ getAll, setAll, hide }: Cookies): Cookies => ({
      getAll,
      setAll(list) {
        const removesRefused = refused && list.every(cookie => !cookie.value);
        refused = false;
        if (!removesRefused) setAll(list);
        else hide?.(list.map(cookie => cookie.name).filter(name => !name.endsWith("-code-verifier")));
      },
    }),
  };
}
