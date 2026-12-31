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
    const { data: { user }, error } = await supabase.auth.getUser();
    const shown = form.get("shownAccount");
    // A page that does not send the account it showed has nothing to compare. Open pages keep the previous save.
    if (typeof shown === "string" && (error || (user?.id ?? "") !== shown)) {
      return { status: "error", error: "Could not match the account on this page. Your note is still here." };
    }
    await saveFeedback({ message: note.data, source: "web", userId: user?.id ?? null });
    return { status: "sent" };
  } catch {
    return { status: "error", error: "Feedback could not be sent right now. Please try again later." };
  }
}
