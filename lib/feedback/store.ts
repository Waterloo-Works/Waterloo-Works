import { charge } from "@/lib/directory/server";
import { prisma } from "@/utils/prisma";
import type { SaveFeedback } from "./intake";

// One site-wide bucket bounds what senders can add to the shared database, since
// signed-out visitors can send too. A flood uses up the day for everyone.
const dailyFeedbackCap = 200;

export const saveFeedback: SaveFeedback = async ({ message, source, userId }) => {
  // In one transaction, so a failed insert does not use up the day's cap.
  await prisma.$transaction(async tx => {
    await charge(tx, "site:feedback", dailyFeedbackCap, 86400);
    // The Worker's role may insert feedback but not select it, and create() reads the row
    // back with RETURNING. createMany() sends a plain INSERT.
    await tx.feedback.createMany({ data: [{ message, source, userId }] });
  });
};
