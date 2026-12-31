"use server";

import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { outOfDateText } from "@/lib/actionError";
import { feedbackMessage, maxFeedbackLength } from "@/lib/feedback/intake";
import { saveFeedback } from "@/lib/feedback/store";
import { createClient } from "@/utils/supabase/server";

export type FeedbackState = { status: "idle" | "sent" } | { status: "error"; error: string };

const mismatch = "Could not match the account on this page. Check the sign-in in another tab, then try again.";

// The form must name the account it showed. An open page from before that argument has no marker, and saving it
// would attach the note to whoever is signed in now.
export async function sendShownFeedback(_previous: FeedbackState, form: FormData): Promise<FeedbackState> {
  const note = feedbackMessage.safeParse(form.get("message"));
  if (!note.success) {
    return { status: "error", error: `Write a note of up to ${maxFeedbackLength.toLocaleString("en")} characters.` };
  }
  const shown = form.get("shownAccount");
  if (typeof shown !== "string") return { status: "error", error: outOfDateText };
  try {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    const account = user?.id ?? null;
    // Supabase 2.75.1 reports a visitor with no cookie as AuthSessionMissingError, not a null user and a null error.
    if (shown === "" && isAuthSessionMissingError(error) && !account) {
      await saveFeedback({ message: note.data, source: "web", userId: null });
      return { status: "sent" };
    }
    if (shown === "" || error || account !== shown) return { status: "error", error: mismatch };
    await saveFeedback({ message: note.data, source: "web", userId: account });
    return { status: "sent" };
  } catch {
    return { status: "error", error: "Feedback could not be sent right now. Please try again later." };
  }
}
