import { isAuthRetryableFetchError } from "@supabase/supabase-js";

/** A missing session is not a failed read. A refused connection, a rate limit or a server error is. */
export function sessionReadFailed(error: { status?: number; name?: string } | null | undefined) {
  if (!error || error.name === "AuthSessionMissingError") return false;
  return isAuthRetryableFetchError(error) || error.status === 429 || (error.status ?? 0) >= 500;
}
