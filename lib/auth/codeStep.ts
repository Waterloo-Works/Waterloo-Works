import { z } from "zod";
import { CODE_LIFETIME_MS } from "./codeRequest.ts";

const key = "waterloo.sign-in-code";
const step = z.object({
  email: z.string().max(254).email(),
  expiresAt: z.number().int(),
  resendAt: z.number().int(),
});
export type CodeStep = z.infer<typeof step>;

// Some browsers deny storage even in a tab. In that case the form still works until reload.
export function rememberCodeStep(value: CodeStep | null) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(step.parse(value)));
    else sessionStorage.removeItem(key);
  } catch {
    return false;
  }
  return true;
}

export function pendingCodeStep(now: number) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const saved = step.parse(JSON.parse(raw));
    if (saved.expiresAt > now && saved.expiresAt <= now + CODE_LIFETIME_MS && saved.resendAt <= saved.expiresAt) return saved;
  } catch {
    // Discard unreadable data just like an expired step.
  }
  rememberCodeStep(null);
  return null;
}
