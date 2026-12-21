export type OAuthUser = {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
};

type Account = {
  id: string;
  email: string;
  fullName?: string;
  source?: string;
};

export async function provisionOAuthUser(user: OAuthUser, save: (data: Account) => Promise<void>) {
  if (!user.id || !user.email) throw new Error("Missing verified identity");
  const meta = user.user_metadata ?? {};
  const fullName = typeof meta.full_name === "string" ? meta.full_name
    : typeof meta.name === "string" ? meta.name : undefined;
  const source = typeof meta.source === "string" ? meta.source : undefined;
  await save({ id: user.id, email: user.email, fullName, source });
}

// Never let untrusted next parameters change the origin of the redirect.
export function afterLogin(base: string, next: string | null) {
  const fallback = new URL("/explore", base);
  if (!next?.startsWith("/") || next.startsWith("//")) return fallback;
  try {
    const url = new URL(next, base);
    return url.origin === fallback.origin ? url : fallback;
  } catch {
    return fallback;
  }
}
