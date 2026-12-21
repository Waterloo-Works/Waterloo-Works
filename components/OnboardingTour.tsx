"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "glisse";
import { ArrowLeft, ArrowRight, Bookmark, Search, Users, X } from "lucide-react";
import steps from "./tour-steps.json";

const icons = [Search, Bookmark, Users];

export function OnboardingTour({ onCompleted }: { onCompleted: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const finished = useRef(false);
  const [index, setIndex] = useState(0);
  const Icon = icons[index];
  const last = index === steps.length - 1;

  useEffect(() => {
    const node = dialog.current!;
    const origin = document.activeElement;
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    node.showModal();
    next.current?.focus({ preventScroll: true });
    return () => {
      node.close();
      document.documentElement.style.overflow = overflow;
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true });
    };
  }, []);

  function finish() {
    if (finished.current) return;
    finished.current = true;
    dialog.current?.close();
    onCompleted();
  }
  function forward() {
    if (last) finish();
    else setIndex(i => Math.min(i + 1, steps.length - 1));
  }
  function back() {
    if (index === 1) next.current?.focus({ preventScroll: true });
    setIndex(i => Math.max(i - 1, 0));
  }
  function navigate(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.nativeEvent.isComposing) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (e.key === "ArrowLeft") back();
    else forward();
  }

  return <dialog ref={dialog} aria-labelledby="welcome-title" aria-describedby="welcome-body"
    onCancel={e => { e.preventDefault(); finish(); }} onKeyDown={navigate}
    className="m-auto max-h-[92dvh] w-[min(27rem,92vw)] overflow-y-auto rounded-3xl border bg-card p-5 text-left text-foreground shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-sm sm:p-6">
    <header className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Icon aria-hidden size={18}/> Quick tour
        <span className="tabular-nums" aria-live="polite">{index + 1} of {steps.length}</span>
      </div>
      <Button aria-label="Skip tour" size="lg" icon={<X />} onClick={finish} />
    </header>
    <div aria-live="polite" aria-atomic="true" className="mt-3 grid">
      {steps.map((step, i) => <div key={step.title} aria-hidden={i !== index}
        className={"col-start-1 row-start-1 " + (i === index ? "" : "invisible")}>
        <h2 id={i === index ? "welcome-title" : undefined}
          className="text-balance font-header text-[1.75rem] leading-tight tracking-tight-02">{step.title}</h2>
        <p id={i === index ? "welcome-body" : undefined}
          className="mt-2 text-pretty text-[15px] leading-6 text-muted-foreground">{step.body}</p>
      </div>)}
    </div>
    <footer className="mt-5 flex items-center justify-between gap-3">
      {index > 0 ? <Button size="lg" aria-keyshortcuts="ArrowLeft" icon={<ArrowLeft />} onClick={back}>Back</Button>
        : <button className="min-h-11 px-2 text-sm text-muted-foreground hover:underline" onClick={finish}>Skip</button>}
      <Button size="lg" ref={next} variant="filled" tint="#734028" aria-keyshortcuts="ArrowRight" onClick={forward}>
        {last ? "Done" : "Next"}{!last && <ArrowRight aria-hidden />}
      </Button>
    </footer>
  </dialog>;
}
