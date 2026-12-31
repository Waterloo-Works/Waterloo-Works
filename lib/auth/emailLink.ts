import { z } from "zod";

export const linkType = z.enum(["invite", "recovery", "email", "magiclink", "signup"]);
export const linkAddress = z.string().max(254).email();
export const linkToken = z.string().regex(/^[A-Za-z0-9_-]{1,256}$/);

export const confirmation = z.object({
  type: linkType,
  token_hash: linkToken,
  email: linkAddress,
  current: z.string().max(254),
  next: z.string().max(4096),
});
