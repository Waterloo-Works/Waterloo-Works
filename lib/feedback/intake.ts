import { z } from "zod";

// prisma/migrations/manual_feedback.sql enforces the same limit in the database.
export const maxFeedbackLength = 2000;

// A browser sends each line break as CR LF. Count it once, before the length check, so a note the box accepted still fits.
export function feedbackText(value: string) {
  return value.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
}

export const feedbackMessage = z.string().transform(feedbackText).pipe(z.string().min(1).max(maxFeedbackLength));

export type FeedbackSource = "web" | "mcp";

// userId is the sender's Supabase user id when they were signed in, otherwise null.
export type SaveFeedback = (note: { message: string; source: FeedbackSource; userId: string | null }) => Promise<void>;
