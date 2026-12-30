export function isSessionRefresh(url: URL) {
  return url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "refresh_token";
}

/**
 * The browser client's fetch. supabase-js signs a person out when a refresh is answered 429, but after a 503 it keeps
 * the session and tries again for up to 30 seconds. A server page cannot wait that long, so it uses visitorAuth.
 */
export const keepRefusedSession: typeof fetch = async (input, init) => {
  const reply = await fetch(input, init);
  const refused = reply.status === 429 && isSessionRefresh(new URL(input instanceof Request ? input.url : input));
  return refused ? new Response(reply.body, { status: 503, headers: reply.headers }) : reply;
};
