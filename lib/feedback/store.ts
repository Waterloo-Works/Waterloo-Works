import { prisma } from "@/utils/prisma";
import type { SaveFeedback } from "./intake";

// The Worker's role may insert feedback but not select it, and create() reads the row
// back with RETURNING. createMany() sends a plain INSERT.
export const saveFeedback: SaveFeedback = async ({ message, source }) => {
  await prisma.feedback.createMany({ data: [{ message, source }] });
};
