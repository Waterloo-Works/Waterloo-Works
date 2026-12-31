/** A missing session is not a failed read. A page with no status, a refused connection, a rate limit or a server error is. */
export function sessionReadFailed(error: { status?: number; name?: string } | null | undefined) {
  if (!error || error.name === "AuthSessionMissingError") return false;
  return !error.status || error.status === 429 || error.status >= 500;
}
