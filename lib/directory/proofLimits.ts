import { verificationEmailsPerAccountPerDay } from "@/lib/auth/codeBudget";

export const directoryPairPerHour = 2;
export const directoryAddressPerHour = 10;
const accountPerHour = 8;

// Pair before the address total, so one account cannot fill someone else's allowance.
// The shared day is charged by chargeVerificationEmail after these, so its key stays in one place.
export function directoryProofCharges(userId: string, slot: string, address: string) {
  const email = address.toLowerCase();
  return [
    ["cooldown:" + userId + slot, 1, 60],
    ["pair:" + userId + " " + email, directoryPairPerHour, 3600],
    ["address:" + email, directoryAddressPerHour, 3600],
    ["user:" + userId, accountPerHour, 3600],
    ["user-day:" + userId, verificationEmailsPerAccountPerDay, 86400],
  ] as const;
}
