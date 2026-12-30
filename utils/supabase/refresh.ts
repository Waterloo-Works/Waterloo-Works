import { combineChunks, stringFromBase64URL } from "@supabase/ssr";

export function isSessionRefresh(url: URL) {
  return url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "refresh_token";
}

/**
 * The browser client's fetch. supabase-js signs a person out when a refresh is answered 429, but after a 503 it keeps
 * the session and tries again for up to 30 seconds. A server page cannot wait that long, so it uses visitorAuth.
 *
 * Every try sends the refresh token the first one held, and supabase-js saves the answer without reading the cookies
 * again. So a try checks them before it goes out and again before its answer counts: a session signed out meanwhile
 * must not come back, and a newer one must not be overwritten.
 */
export function keepRefusedSession(cookieName: string, getAll: () => { name: string; value?: string }[]): typeof fetch {
  const answerIfChanged = async (refreshToken: string) => {
    const cookies = getAll();
    const saved = await combineChunks(cookieName, name => cookies.find(cookie => cookie.name === name)?.value);
    // A nonretryable error would make supabase-js remove whatever is saved by now: a newer session, or the code verifier
    // of a Google sign-in begun since. So a signed-out tab is told to wait, and a newer session is its answer.
    if (!saved) return new Response(null, { status: 503 });
    const session = saved.startsWith("base64-") ? stringFromBase64URL(saved.slice("base64-".length)) : saved;
    return JSON.parse(session).refresh_token === refreshToken ? null : new Response(session);
  };

  return async (input, init) => {
    if (!isSessionRefresh(new URL(input instanceof Request ? input.url : input))) return fetch(input, init);
    const refreshToken: string = JSON.parse(String(init?.body)).refresh_token;
    const changed = await answerIfChanged(refreshToken);
    if (changed) return changed;
    const reply = await fetch(input, init), body = await reply.text();
    return await answerIfChanged(refreshToken) ??
      new Response(body, { status: reply.status === 429 ? 503 : reply.status, headers: reply.headers });
  };
}
