"use client";

import { useEffect, useState } from "react";
import { linkAddress, linkToken } from "@/lib/auth/emailLink";

type Props = { type: string; current: string; legacyToken?: string; next: string };

export function ConfirmEmail({ type, current, legacyToken, next }: Props) {
  const [link, setLink] = useState<{ token: string; address?: string }>();
  const [entered, setEntered] = useState("");
  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const token = linkToken.safeParse(legacyToken ?? fragment.get("token_hash"));
    const address = linkAddress.safeParse(fragment.get("email"));
    if (!token.success || (!legacyToken && !address.success)) {
      window.location.replace("/auth/error?error=No%20token%20hash%20or%20type");
      return;
    }
    setLink({ token: token.data, address: address.data });
  }, [legacyToken]);

  const email = link?.address ?? entered.trim();
  const switching = current && email && current.toLowerCase() !== email.toLowerCase();
  return <form method="post" action="/auth/confirm/accept" className="space-y-4 text-center ph-no-capture">
    <h1 className="font-header text-h3 tracking-tight-02">{switching ? "Switch accounts?" : type === "invite" ? "Invitation" : "Sign in"}</h1>
    {current && <p className="break-words text-sm">Signed in as <bdi>{current}</bdi></p>}
    {link ? <>
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="token_hash" value={link.token} />
      <input type="hidden" name="current" value={current} />
      <input type="hidden" name="next" value={next} />
      {!link.address && <input type="email" autoComplete="email" aria-label="Email that received the link"
        placeholder="Email that received the link" required maxLength={254} value={entered}
        onChange={event => setEntered(event.target.value)} className="w-full rounded-xl border bg-background px-4 py-3" />}
      <button type="submit" name="email" value={email} disabled={!linkAddress.safeParse(email).success}
        className="w-full rounded-xl bg-primary px-4 py-3.5 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
        {email ? <>{switching ? "Switch to" : "Sign in as"} <bdi className="[overflow-wrap:anywhere]">{email}</bdi></> : "Sign in"}
      </button>
    </> : <div className="h-12 rounded-xl bg-muted" aria-busy="true" />}
    <a href={current ? "/explore" : "/login"} className="block text-sm underline">Cancel</a>
  </form>;
}
