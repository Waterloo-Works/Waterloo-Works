"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { sendFeedback, type FeedbackState } from "@/app/actions/feedback";
import { Textarea } from "@/components/ui/textarea";
import { maxFeedbackLength } from "@/lib/feedback/intake";

const idle: FeedbackState = { status: "idle" };

export function FeedbackForm() {
  const [state, action, pending] = useActionState(sendFeedback, idle);
  // Controlled, so a refused or failed send keeps what the person wrote.
  const [text, setText] = useState("");

  if (state.status === "sent") {
    return <div role="status" className="ds-card mt-6 space-y-3">
      <p className="font-header text-2xl tracking-tight-02">Thanks, your note was sent.</p>
      <Link href="/explore" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">Back to Explore</Link>
    </div>;
  }

  return <form action={action} className="mt-6 space-y-3">
    <label htmlFor="feedback-message" className="block text-sm font-medium">Your note</label>
    <Textarea id="feedback-message" name="message" required rows={6} maxLength={maxFeedbackLength}
      value={text} onChange={event => setText(event.target.value)}
      placeholder="A role, company or city you couldn’t find" className="bg-card"
      aria-describedby={state.status === "error" ? "feedback-error" : undefined} />
    {state.status === "error" && <p id="feedback-error" role="alert" className="text-sm text-red-700 dark:text-red-300">{state.error}</p>}
    <button type="submit" disabled={pending}
      className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60">
      {pending ? "Sending…" : "Send feedback"}
    </button>
  </form>;
}
