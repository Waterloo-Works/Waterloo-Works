"use server";

import { feedbackMessage, maxFeedbackLength } from "@/lib/feedback/intake";
import { saveFeedback } from "@/lib/feedback/store";

export type FeedbackState = { status: "idle" | "sent" } | { status: "error"; error: string };

export async function sendFeedback(_previous: FeedbackState, form: FormData): Promise<FeedbackState> {
  const note = feedbackMessage.safeParse(form.get("message"));
  if (!note.success) {
    return { status: "error", error: `Write a note of up to ${maxFeedbackLength.toLocaleString("en")} characters.` };
  }
  try {
    await saveFeedback({ message: note.data, source: "web" });
    return { status: "sent" };
  } catch {
    return { status: "error", error: "Feedback could not be sent right now. Please try again later." };
  }
}
