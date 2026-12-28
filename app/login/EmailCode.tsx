"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { requestLoginCode, confirmLoginCode } from "@/app/actions/email-login";
import { afterLogin } from "@/lib/auth/provision-user";
import { useTurnstile } from "@/hooks/use-turnstile";

// Matches Supabase Auth's email OTP expiry (600 seconds) and the code email's "It expires in 10 minutes."
const CODE_LIFETIME_MS = 10 * 60 * 1000;
// Supabase Auth refuses another email to the same address within 60 seconds of the last one (its minimum interval).
const RESEND_AFTER_MS = 60 * 1000;

export function EmailCode({ alternatives }: { alternatives?: ReactNode }) {
  const [email, setEmail] = useState("");
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  const [code, setCode] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const emailField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const turnstile = useTurnstile();
  const sent = expiresAt > 0;
  const secondsLeft = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const expired = sent && secondsLeft === 0;
  // A complete code left in a usable field is one whose check ended without a clear answer: the 8th digit starts the
  // check, and a wrong code and Send again empty the field. The code step has no submit button and a phone's numeric
  // keypad has no Enter key, so the message's "Try again" then submits the code as shown.
  const retry = sent && !expired && code.length === 8;

  // Each tick lands when the shown second changes, so the step turns to expired at expiresAt itself; a fixed interval
  // could show 0:01 for up to one interval longer, after Supabase has already expired the code.
  useEffect(() => {
    if (!expiresAt) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (time: number) => {
      timer = setTimeout(() => {
        const next = Date.now();
        setNow(next);
        if (next < expiresAt) schedule(next);
      }, (expiresAt - time) % 1000 || 1000);
    };
    schedule(Date.now());
    return () => clearTimeout(timer);
  }, [expiresAt]);

  // Disabling or removing the focused control (the code field at expiry, a field or button while a request runs) drops
  // focus to the page, stranding keyboard and screen-reader users; once the step settles, focus moves to what it now asks for.
  useEffect(() => {
    const focused = document.activeElement as HTMLElement & { disabled?: boolean } | null;
    if (pending || (focused && focused !== document.body && !focused.disabled)) return;
    (expired ? submitButton : sent ? codeField : emailField).current?.focus();
  }, [pending, expired, sent]);

  const send = () => start(async () => {
    setError("");
    setCode("");
    // Supabase starts the code's lifetime while handling this request, so counting from before it never overstates the time left.
    const requestedAt = Date.now();
    try {
      const result = await requestLoginCode(email, await turnstile.token());
      if (result === "sent") {
        setNow(Date.now());
        setExpiresAt(requestedAt + CODE_LIFETIME_MS);
        // The answer arrives after Supabase records the send, so counting from it never offers Send again too early.
        setResendAt(Date.now() + RESEND_AFTER_MS);
      } else setError(result === "limited" ? "Too many codes. Try again later." : "Couldn't send a code. Try again.");
    } catch { setError("Something went wrong. Try again."); }
  });
  const check = (entered: string) => start(async () => {
    setError("");
    try {
      const result = await confirmLoginCode(email, entered);
      if (result === "signed-in") {
        const next = new URLSearchParams(window.location.search).get("next");
        window.location.assign(afterLogin(window.location.origin, next).href);
      } else if (result === "wrong") {
        setCode("");
        setError("That code didn't work.");
      } else setError("Couldn't check the code.");
    } catch { setError("Couldn't check the code."); }
  });
  // Pasted codes often carry a space or dash, so keep the digits rather than let maxLength cut the paste short.
  const enterCode = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 8);
    setCode(digits);
    if (digits.length === 8 && !pending) check(digits);
  };

  return <>
    {/* With no submit button on the code step, Enter in its one field still submits the form (implicit submission). */}
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (sent && !expired) check(code); else send(); }}>
      {sent ? <>
        <p className="text-sm break-words">
          Code sent to {email}{" "}
          <button type="button" className="underline" disabled={pending} onClick={() => { setExpiresAt(0); setCode(""); setError(""); }}>Change</button>
        </p>
        {!expired && <input ref={codeField} required autoFocus aria-label="Sign-in code" className="w-full px-4 py-3 rounded-xl border bg-background disabled:opacity-60"
          autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{8}" value={code} disabled={pending}
          placeholder="Code" onChange={e => enterCode(e.target.value)} />}
        <div className="flex items-baseline justify-between gap-4 text-sm">
          <p role="timer" className="text-muted-foreground tabular-nums">
            {expired ? "Code expired" : `Expires in ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`}
          </p>
          {!expired && now >= resendAt && <button type="button" className="underline" disabled={pending} onClick={send}>Send again</button>}
        </div>
      </> : <input ref={emailField} required autoFocus type="email" autoComplete="email" aria-label="Email address" placeholder="Email"
        value={email} onChange={e => setEmail(e.target.value)} disabled={pending}
        className="w-full px-4 py-3 rounded-xl border bg-background" />}
      {/* Stays mounted on the code step so Send again can take a fresh token. Hidden unless Cloudflare asks for a click. */}
      {turnstile.box && <div ref={turnstile.box} className={turnstile.shown ? undefined : "!mt-0"} />}
      {/* Dark mode's --destructive is a fill red that reads about 1.4:1 as text on the card. React clears the message
          only when its request ends, so hiding it while pending keeps its Try again from running a second time. */}
      {error && !pending && <p role="alert" className="text-sm text-destructive dark:text-red-300">
        {error}{retry && <> <button type="submit" className="underline">Try again</button>.</>}
      </p>}
      {(!sent || expired) && <button ref={submitButton} type="submit" disabled={pending} className="w-full rounded-xl bg-primary text-primary-foreground py-3.5 font-medium disabled:opacity-60">
        {pending ? "Please wait…" : sent ? "Send again" : "Continue"}
      </button>}
    </form>
    {!sent && alternatives}
  </>;
}
