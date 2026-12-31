function decodeBase64Url(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  return atob(padded);
}

/** The account id in this tab's auth cookie, null when the cookie is absent, undefined when it cannot be read. */
export function accountIdFromAuthCookie(cookieHeader: string, cookieName: string): string | null | undefined {
  const row = cookieHeader.split("; ").find((part) => part.startsWith(cookieName + "="));
  if (!row) return null;
  let raw = row.slice(cookieName.length + 1);
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return undefined;
  }
  if (!raw.startsWith("base64-")) return undefined;
  try {
    const session = JSON.parse(decodeBase64Url(raw.slice("base64-".length))) as { user?: { id?: unknown } };
    return typeof session.user?.id === "string" && session.user.id ? session.user.id : undefined;
  } catch {
    return undefined;
  }
}
