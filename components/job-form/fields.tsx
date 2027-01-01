"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

export const box = "min-h-11 min-w-0 rounded-lg bg-card px-3 py-2.5 font-normal text-base text-foreground ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring aria-[invalid=true]:ring-red-700 dark:aria-[invalid=true]:ring-red-300";
export const control = `mt-2 w-full ${box}`;
// Keep the native select layout: block puts its arrow on a separate line in Chromium.
export const field = `block ${control}`;

// The margin keeps a focused error below the fixed phone header and above the soft keyboard.
export function Field({ name, label, error, className = "", children }: {
  name: string; label: string; error?: string; className?: string;
  children: (props: { name: string; "aria-invalid": boolean; "aria-describedby"?: string }) => React.ReactNode;
}) {
  return (
    <div data-field className={`min-w-0 scroll-mt-20 ${className}`}>
      <label className="block">
        {label}
        {children({ name, "aria-invalid": !!error, "aria-describedby": error ? `${name}-error` : undefined })}
      </label>
      {error && <p id={`${name}-error`} className="mt-1.5 break-words font-normal text-red-700 dark:text-red-300">{error}</p>}
    </div>
  );
}

// A new tab, so signing in never discards what was typed or attached here.
export function SignInLink({ children, next = "/post-job" }: { children: string; next?: string }) {
  return <a href={`/login?next=${encodeURIComponent(next)}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center underline underline-offset-4">{children}</a>;
}

// A separate tab, so checking submissions never discards what was typed or attached here.
export function SubmissionsLink({ children, className = "" }: { children: string; className?: string }) {
  return <a href="/my-jobs" target="_blank" rel="noopener" className={`underline underline-offset-4${className ? ` ${className}` : ""}`}>{children}<span className="sr-only"> (opens in a new tab)</span></a>;
}

// Long links and descriptions wrap and stay fully visible instead of scrolling inside their box.
export function GrowingTextarea(props: React.ComponentProps<"textarea">) {
  const ref = useRef<HTMLTextAreaElement>(null);
  function fit() {
    const area = ref.current;
    if (!area) return;
    area.style.height = "auto";
    area.style.height = `${area.scrollHeight}px`;
  }
  useLayoutEffect(fit);
  useEffect(() => {
    const observer = new ResizeObserver(fit);
    observer.observe(ref.current!.parentElement!);
    return () => observer.disconnect();
  }, []);
  return <textarea {...props} ref={ref} onInput={fit} />;
}

// One line of data even though it wraps: Enter submits, as in an input, unless it is finishing a composed
// character, and pasted line breaks become `joined`.
function oneLine(joined: string) {
  return {
    rows: 1,
    onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
      if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    },
    onChange(event: React.ChangeEvent<HTMLTextAreaElement>) {
      const area = event.currentTarget;
      if (/[\r\n]/.test(area.value)) area.value = area.value.replace(/[\r\n]+/g, joined);
    },
  };
}

export const lineArea = oneLine(" ");
export const urlArea = { ...oneLine(""), inputMode: "url", autoCapitalize: "off", autoCorrect: "off", spellCheck: false } as const;
