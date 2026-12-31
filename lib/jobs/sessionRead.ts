/** A missing session is not a failed read. A 5xx response or a network failure is. */
export function sessionReadFailed(error: { status?: number; name?: string } | null | undefined) {
  if (!error || error.name === "AuthSessionMissingError") return false;
  return error.status === undefined || error.status >= 500;
}
