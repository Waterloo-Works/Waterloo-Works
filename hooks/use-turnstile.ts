"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";

type Turnstile = {
  render(box: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
};

const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
// Cloudflare refuses api.js served from anywhere else, so it is never bundled or proxied.
const scriptUrl = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
// Long enough for a person to finish a check that asks for a click.
const waitMs = 30_000;
let script: Promise<Turnstile> | undefined;

function loadTurnstile() {
  script ??= new Promise<Turnstile>((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = scriptUrl;
    tag.async = true;
    tag.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile);
    tag.onerror = () => {
      script = undefined;
      tag.remove();
      reject(new Error("Turnstile did not load"));
    };
    document.head.appendChild(tag);
  });
  return script;
}

/**
 * Cloudflare Turnstile for sign-in code requests. The check stays hidden
 * unless Cloudflare wants a click. A token works once, so `token()` hands
 * each one out once and starts the next; it gives nothing without a site key.
 */
export function useTurnstile() {
  const { resolvedTheme } = useTheme();
  // Read when the check renders, so switching themes does not throw away a token.
  const theme = useRef(resolvedTheme);
  theme.current = resolvedTheme;
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);
  const widget = useRef<{ turnstile: Turnstile; id: string }>(undefined);
  const ready = useRef("");
  const failed = useRef(false);
  const waiter = useRef<(token?: string) => void>(undefined);
  const retry = useRef<() => void>(undefined);

  useEffect(() => {
    if (!siteKey || !box) return;
    let gone = false;
    const show = () => loadTurnstile().then(turnstile => {
      if (gone) return;
      const id = turnstile.render(box, {
        sitekey: siteKey,
        appearance: "interaction-only",
        // Flexible fills the form but needs 300px; compact fits a narrower phone form.
        size: box.clientWidth < 300 ? "compact" : "flexible",
        theme: theme.current === "dark" ? "dark" : "light",
        callback: (token: string) => {
          if (waiter.current) waiter.current(token);
          else ready.current = token;
        },
        "expired-callback": () => { ready.current = ""; },
      });
      widget.current = { turnstile, id };
    }, () => {
      failed.current = true;
      waiter.current?.();
    });
    show();
    retry.current = show;
    return () => {
      gone = true;
      retry.current = undefined;
      if (widget.current) widget.current.turnstile.remove(widget.current.id);
      widget.current = undefined;
      ready.current = "";
    };
  }, [box]);

  // The hidden check still holds an empty element, so the page reads its height to keep spacing for a visible one only.
  useEffect(() => {
    if (!box) return;
    const watch = new ResizeObserver(() => setShown(box.offsetHeight > 0));
    watch.observe(box);
    return () => watch.disconnect();
  }, [box]);

  const token = useCallback(async (): Promise<string | undefined> => {
    if (!siteKey) return undefined;
    // Where tokens are checked, a press without one is refused, and when Supabase Auth
    // does the checking the press has already charged the person's code limits. So a
    // failed load is tried again here rather than left failed until the page reloads.
    // It is called directly: a state update made here would wait for the sign-in
    // transition that is waiting on this token.
    if (failed.current) {
      failed.current = false;
      retry.current?.();
    }
    let value = ready.current;
    if (!value) {
      value = await new Promise<string>(resolve => {
        const timer = setTimeout(() => resolve(""), waitMs);
        waiter.current = (token = "") => { clearTimeout(timer); resolve(token); };
      });
      waiter.current = undefined;
    }
    ready.current = "";
    if (widget.current) widget.current.turnstile.reset(widget.current.id);
    return value || undefined;
  }, []);

  return { box: siteKey ? setBox : undefined, shown, token };
}
