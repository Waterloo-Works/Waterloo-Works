import { verificationEmailsPerAccountPerDay, verificationEmailsPerDay } from "@/lib/auth/codeBudget";

export const directoryPairPerHour = 2;
export const directoryAddressPerHour = 10;
const accountPerHour = 8;

// Pair before the address total, so one account cannot fill someone else's allowance.
// The account day is before the shared day, so one account cannot empty the site bucket.
export function directoryProofCharges(userId: string, slot: string, address: string) {
  const email = address.toLowerCase();
  return [
    ["cooldown:" + userId + slot, 1, 60],
    ["pair:" + userId + " " + email, directoryPairPerHour, 3600],
    ["address:" + email, directoryAddressPerHour, 3600],
    ["user:" + userId, accountPerHour, 3600],
    ["user-day:" + userId, verificationEmailsPerAccountPerDay, 86400],
    ["site:verification", verificationEmailsPerDay, 86400],
  ] as const;
}
