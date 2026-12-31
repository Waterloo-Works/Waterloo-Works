"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { requestLoginCode, confirmLoginCode } from "@/app/actions/email-login";
import { afterLogin } from "@/lib/auth/provision-user";
import { useTurnstile } from "@/hooks/use-turnstile";
import { actionError, outOfDate } from "@/lib/actionError";
import { refusalMessage, requestAfterCheck } from "@/lib/auth/codeRequest";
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
  const retry = sent && !expired && code.length === 8 && error !== outOfDate;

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
    try {
      const outcome = await requestAfterCheck(
        () => turnstile.token(),
        () => Date.now(),
        captcha => requestLoginCode(email, captcha),
      );
      if (outcome.result === "sent" && outcome.expiresAt !== undefined) {
        setNow(Date.now());
        setExpiresAt(outcome.expiresAt);
        // The answer arrives after Supabase records the send, so counting from it never offers Send again too early.
        setResendAt(Date.now() + RESEND_AFTER_MS);
      } else if (outcome.result !== "sent") setError(refusalMessage(outcome.result));
    } catch (err) { setError(actionError(err, "Something went wrong. Try again.")); }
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
    } catch (err) { setError(actionError(err, "Couldn't check the code.")); }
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
      {/* --destructive is a fill red: as text it reads about 3.8:1 on the white card and 1.4:1 on the dark one. React clears
          the message only when its request ends, so hiding it while pending keeps its Try again from running a second time. */}
      {error && !pending && <p role="alert" className="text-sm text-red-700 dark:text-red-300">
        {error}{retry && <> <button type="submit" className="underline">Try again</button>.</>}
      </p>}
      {(!sent || expired) && <button ref={submitButton} type="submit" disabled={pending} className="w-full rounded-xl bg-primary text-primary-foreground py-3.5 font-medium disabled:opacity-60">
        {pending ? "Please wait…" : sent ? "Send again" : "Continue"}
      </button>}
    </form>
    {!sent && alternatives}
  </>;
}
