type Account = { email?: string; user_metadata?: { full_name?: unknown } } | null;

/** The name and initials the account menus show. A name of only spaces counts as none, so the email address stands in. */
export function accountLabel(account: Account) {
  const words = String(account?.user_metadata?.full_name || "").trim().split(/\s+/);
  const name = words.join(" ");
  const initials = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (name || account?.email || "U")[0];
  return { name: name || account?.email, initials: initials.toUpperCase() };
}
