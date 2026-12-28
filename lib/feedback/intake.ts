import { z } from "zod";

// prisma/migrations/manual_feedback.sql enforces the same limit in the database.
export const maxFeedbackLength = 2000;

export const feedbackMessage = z.string().trim().min(1).max(maxFeedbackLength);

export type FeedbackSource = "web" | "mcp";

// userId is the sender's Supabase user id when they were signed in, otherwise null.
export type SaveFeedback = (note: { message: string; source: FeedbackSource; userId: string | null }) => Promise<void>;
