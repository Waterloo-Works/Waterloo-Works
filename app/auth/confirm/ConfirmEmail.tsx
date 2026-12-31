"use client";

import { useEffect, useState } from "react";
import { linkAddress, linkToken } from "@/lib/auth/emailLink";

type Props = { type: string; current: string; legacyToken?: string; next: string };

export function ConfirmEmail({ type, current, legacyToken, next }: Props) {
  const [link, setLink] = useState<{ hash: string; token: string; address?: string }>();
  const [entered, setEntered] = useState("");
  useEffect(() => {
    // A second invitation in this tab can change only the fragment, without remounting the form.
    function readLink() {
      const { hash } = window.location;
      const fragment = new URLSearchParams(hash.slice(1));
      const token = linkToken.safeParse(legacyToken ?? fragment.get("token_hash"));
      const address = linkAddress.safeParse(fragment.get("email"));
      setEntered("");
      if (!token.success || (!legacyToken && !address.success)) {
        setLink(undefined);
        window.location.replace("/auth/error?error=No%20token%20hash%20or%20type");
        return;
      }
      setLink({ hash, token: token.data, address: address.data });
    }
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, [legacyToken]);

  const email = link?.address ?? entered.trim();
  const switching = current && email && current.toLowerCase() !== email.toLowerCase();
  return <form method="post" action="/auth/confirm/accept" className="space-y-4 text-center ph-no-capture"
    onSubmit={event => {
      // Navigation can precede the hashchange event and React's next render.
      if (link?.hash !== window.location.hash) event.preventDefault();
    }}>
    <h1 className="font-header text-h3 tracking-tight-02">{switching ? "Switch accounts?" : type === "invite" ? "Invitation" : "Sign in"}</h1>
    {current && <p className="break-words text-sm">Signed in as <bdi>{current}</bdi></p>}
    {link ? <>
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="token_hash" value={link.token} />
      <input type="hidden" name="current" value={current} />
      <input type="hidden" name="next" value={next} />
      {!link.address && <input type="email" autoComplete="email" aria-label="Email that received the link"
        placeholder="Email that received the link" required maxLength={254} value={entered}
        onChange={event => setEntered(event.target.value)}
        className="w-full rounded-xl border bg-background px-4 py-3 placeholder:text-muted-foreground dark:placeholder:text-gray-400" />}
      <button type="submit" name="email" value={email} disabled={!linkAddress.safeParse(email).success}
        className="w-full rounded-xl bg-primary px-4 py-3.5 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
        {email ? <>{switching ? "Switch to" : "Sign in as"} <bdi className="[overflow-wrap:anywhere]">{email}</bdi></> : "Sign in"}
      </button>
    </> : <div className="h-12 rounded-xl bg-muted" aria-busy="true" />}
    <a href={current ? "/explore" : "/login"} className="block text-sm underline">Cancel</a>
  </form>;
}
