import { charge } from "@/lib/directory/server";
import { prisma } from "@/utils/prisma";
import type { SaveFeedback } from "./intake";

// One site-wide bucket bounds what anonymous senders can add to the shared database
// without storing anything about them. A flood uses up the day for everyone.
const dailyFeedbackCap = 200;

export const saveFeedback: SaveFeedback = async ({ message, source }) => {
  // In one transaction, so a failed insert does not use up the day's cap.
  await prisma.$transaction(async tx => {
    await charge(tx, "site:feedback", dailyFeedbackCap, 86400);
    // The Worker's role may insert feedback but not select it, and create() reads the row
    // back with RETURNING. createMany() sends a plain INSERT.
    await tx.feedback.createMany({ data: [{ message, source }] });
  });
};
