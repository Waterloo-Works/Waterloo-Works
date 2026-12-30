"use server";

import { feedbackMessage, maxFeedbackLength } from "@/lib/feedback/intake";
import { saveFeedback } from "@/lib/feedback/store";
import { createClient } from "@/utils/supabase/server";

export type FeedbackState = { status: "idle" | "sent" } | { status: "error"; error: string };

export async function sendFeedback(_previous: FeedbackState, form: FormData): Promise<FeedbackState> {
  const note = feedbackMessage.safeParse(form.get("message"));
  if (!note.success) {
    return { status: "error", error: `Write a note of up to ${maxFeedbackLength.toLocaleString("en")} characters.` };
  }
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    await saveFeedback({ message: note.data, source: "web", userId: user?.id ?? null });
    return { status: "sent" };
  } catch {
    return { status: "error", error: "Feedback could not be sent right now. Please try again later." };
  }
}
