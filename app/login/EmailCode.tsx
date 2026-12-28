"use client";

import { useState, useTransition, type ReactNode } from "react";
import { requestLoginCode, confirmLoginCode } from "@/app/actions/email-login";
import { afterLogin } from "@/lib/auth/provision-user";
import { useTurnstile } from "@/hooks/use-turnstile";

export function EmailCode({ alternatives }: { alternatives?: ReactNode }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const turnstile = useTurnstile();
  const submit = (entered = code) => start(async () => {
    setError("");
    try {
      if (!sent) {
        if (await requestLoginCode(email, await turnstile.token())) setSent(true);
        else setError("Couldn't send a code. Try again.");
      } else if (await confirmLoginCode(email, entered)) {
        const next = new URLSearchParams(window.location.search).get("next");
        window.location.assign(afterLogin(window.location.origin, next).href);
      } else setError("That code didn't work.");
    } catch { setError("Something went wrong. Try again."); }
  });
  // Pasted codes often carry a space or dash, so keep the digits rather than let maxLength cut the paste short.
  const enterCode = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 8);
    setCode(digits);
    if (digits.length === 8 && !pending) submit(digits);
  };

  return <>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); submit(); }}>
      {sent ? <>
        <p className="text-sm break-words">Code sent to {email}</p>
        <input required autoFocus aria-label="Sign-in code" className="w-full px-4 py-3 rounded-xl border bg-background"
          autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{8}" value={code}
          placeholder="Code" onChange={e => enterCode(e.target.value)} />
      </> : <input required autoFocus type="email" autoComplete="email" aria-label="Email address" placeholder="Email"
        value={email} onChange={e => setEmail(e.target.value)} disabled={pending}
        className="w-full px-4 py-3 rounded-xl border bg-background" />}
      {!sent && turnstile.box && <div ref={turnstile.box} className={turnstile.shown ? undefined : "!mt-0"} />}
      {/* Dark mode's --destructive is a fill red that reads about 1.4:1 as text on the card. */}
      {error && <p role="alert" className="text-sm text-destructive dark:text-red-300">{error}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-xl bg-primary text-primary-foreground py-3.5 font-medium disabled:opacity-60">
        {pending ? "Please wait…" : sent ? "Sign in" : "Continue"}
      </button>
      {sent && <button type="button" className="text-sm underline" onClick={() => { setSent(false); setCode(""); setError(""); }}>Change email</button>}
    </form>
    {!sent && alternatives}
  </>;
}
