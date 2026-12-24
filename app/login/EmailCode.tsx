"use client";

import { useState, useTransition, type ReactNode } from "react";
import { requestLoginCode, confirmLoginCode } from "@/app/actions/email-login";
import { afterLogin } from "@/lib/auth/provision-user";

export function EmailCode({ alternatives }: { alternatives?: ReactNode }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const submit = (entered = code) => start(async () => {
    setError("");
    try {
      if (!sent) {
        if (await requestLoginCode(email)) setSent(true);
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
      {/* --destructive is a fill red: as text it reads about 3.8:1 on the white card and 1.4:1 on the dark one. */}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-xl bg-primary text-primary-foreground py-3.5 font-medium disabled:opacity-60">
        {pending ? "Please wait…" : sent ? "Sign in" : "Continue"}
      </button>
      {sent && <button type="button" className="text-sm underline" onClick={() => { setSent(false); setCode(""); setError(""); }}>Change email</button>}
    </form>
    {!sent && alternatives}
  </>;
}
