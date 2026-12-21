"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, Search, Users, X } from "lucide-react";

const steps = [
  { icon: Search, title: "Find a role", body: "Search by title, company or skill. Filter by location and job type to narrow your results." },
  { icon: Bookmark, title: "Keep a shortlist", body: "Choose the bookmark beside a job to keep it in Saved. Open the listing to apply on the company’s site." },
  { icon: Users, title: "Meet people", body: "Find classmates and alumni in People. To join, verify your Waterloo email and a work or personal email." },
];

export function OnboardingTour({ onCompleted }: { onCompleted: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const finished = useRef(false);
  const [index, setIndex] = useState(0);
  const { icon: Icon } = steps[index];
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
    if (document.activeElement?.tagName === "A") next.current?.focus({ preventScroll: true });
    if (e.key === "ArrowLeft") back();
    else forward();
  }

  return <dialog ref={dialog} aria-labelledby="welcome-title" aria-describedby="welcome-body"
    onCancel={e => { e.preventDefault(); finish(); }} onKeyDown={navigate}
    className="m-auto max-h-[92dvh] w-[min(27rem,92vw)] overflow-y-auto rounded-3xl border-0 bg-white p-0 text-left text-stone-950 shadow-2xl [&_button:focus-visible]:outline [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-emerald-700 backdrop:bg-black/45 backdrop:backdrop-blur-sm">
    <div className="flex items-center justify-between px-5 pt-4">
      <div className="flex items-center gap-2 text-sm font-medium text-stone-600">
        <Icon size={18} aria-hidden /> Quick tour
      </div>
      <button type="button" aria-label="Skip tour" onClick={finish} className="grid size-11 place-items-center rounded-full hover:bg-stone-100"><X size={19}/></button>
    </div>
    <div aria-live="polite" aria-atomic="true" className="px-6 pt-3">
      <div className="mb-4 flex items-center gap-2 text-xs font-medium text-stone-600">
        <span>Step {index + 1} of {steps.length}</span>
        {steps.map((s, i) => <span key={s.title} aria-hidden className={i <= index ? "h-1 w-5 rounded bg-emerald-800" : "h-1 w-5 rounded bg-stone-200"}/>)}
      </div>
      {/* The tallest step sets the size. Inactive steps neither receive focus nor enter the accessibility tree. */}
      <div className="grid pb-4">
        {steps.map((step, i) => <div key={step.title} aria-hidden={i !== index}
          className={"col-start-1 row-start-1 " + (i === index ? "" : "invisible pointer-events-none")}>
          <h2 id={i === index ? "welcome-title" : undefined} className="font-header text-3xl leading-tight tracking-tight">{step.title}</h2>
          <p id={i === index ? "welcome-body" : undefined} className="mt-3 text-base leading-relaxed text-stone-600">{step.body}</p>
          {i === steps.length - 1 && <a className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-emerald-800 underline underline-offset-4"
            href="https://discord.gg/mCQxDnKtNu" tabIndex={i === index ? 0 : -1} target="_blank" rel="noopener noreferrer">
            Join Discord <ArrowUpRight size={15}/>
          </a>}
        </div>)}
      </div>
    </div>
    <div className="px-6 pb-6">
      <p className="mb-4 flex flex-wrap items-center gap-1 text-xs font-medium text-stone-700 min-[370px]:gap-1.5 min-[370px]:text-sm">
        <span className="hidden min-[370px]:inline">Use</span> <kbd className="rounded-md border border-stone-300 bg-stone-50 px-1.5 font-sans text-lg leading-6">←</kbd>
        <kbd className="rounded-md border border-stone-300 bg-stone-50 px-1.5 font-sans text-lg leading-6">→</kbd> to navigate
        <span className="whitespace-nowrap">· Esc to skip</span>
      </p>
      <div className="flex items-center justify-between gap-2 border-t border-stone-200 pt-4 text-sm font-medium">
        <button type="button" disabled={!index} aria-keyshortcuts="ArrowLeft" onClick={back}
          className="flex min-h-11 items-center gap-2 rounded-full px-3 hover:bg-stone-100 disabled:cursor-default disabled:text-stone-400 disabled:hover:bg-transparent"><ArrowLeft size={16}/> Back</button>
        <button type="button" ref={next} aria-keyshortcuts="ArrowRight" onClick={forward}
          className="flex min-h-11 min-w-28 items-center justify-center gap-2 rounded-full bg-stone-950 px-5 text-white hover:bg-stone-800">{last ? "Done" : "Next"} <ArrowRight size={16}/></button>
      </div>
    </div>
  </dialog>;
}
