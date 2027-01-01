"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { sendShownFeedback, type FeedbackState } from "@/app/actions/feedback";
import { Textarea } from "@/components/ui/textarea";
import { actionError, outOfDateText } from "@/lib/actionError";
import { maxFeedbackLength } from "@/lib/feedback/intake";

const idle: FeedbackState = { status: "idle" };

// An action that throws would replace the whole page, and what the person wrote, with the error screen.
async function send(previous: FeedbackState, form: FormData): Promise<FeedbackState> {
  try {
    return await sendShownFeedback(previous, form);
  } catch (error) {
    return { status: "error", error: actionError(error, "Feedback could not be sent right now. Please try again later.", outOfDateText) };
  }
}

// React calls a ref again whenever the function changes, so an inline one would take the focus back on each redraw.
const focusOnce = (line: HTMLElement | null) => line?.focus();

export function FeedbackForm({ labelledBy, senderEmail, senderId }: { labelledBy: string; senderEmail: string | null; senderId: string | null }) {
  const [state, action, pending] = useActionState(send, idle);
  // Controlled, so a refused or failed send keeps what the person wrote.
  const [text, setText] = useState("");

  if (state.status === "sent") {
    return <div className="ds-card mt-6 space-y-3">
      <h2 ref={focusOnce} tabIndex={-1} className="w-fit font-header text-2xl tracking-tight-02 outline-offset-4">Thanks, we got it.</h2>
      <Link href="/explore" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">Back to Explore</Link>
    </div>;
  }

  return <form action={action} onSubmit={event => { if (pending) event.preventDefault(); }} className="mt-6 space-y-3">
    <input type="hidden" name="shownAccount" value={senderId ?? ""} />
    <Textarea id="feedback-message" name="message" required rows={6} maxLength={maxFeedbackLength}
      value={text} onChange={event => setText(event.target.value)}
      placeholder="A role, company or city you couldn’t find" className="bg-card"
      aria-labelledby={labelledBy}
      aria-describedby={state.status === "error" ? "feedback-error" : undefined} />
    {/* Gone while it sends, so a second refusal in the same words is read out too. */}
    {state.status === "error" && !pending && <p id="feedback-error" role="alert" className="text-sm text-red-700 dark:text-red-300">{state.error}</p>}
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button type="submit" aria-disabled={pending || undefined}
        className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90 aria-disabled:opacity-60">
        {pending ? "Sending…" : "Send"}
      </button>
      {senderEmail && <p className="min-w-0 break-all text-sm text-muted-foreground">Sent as {senderEmail}</p>}
    </div>
  </form>;
}
