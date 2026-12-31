/**
 * The sentence for the error value in a sign-in error page's address. Anyone can write that address, so the value only
 * picks a sentence and is never shown. The cases are the values app/auth/callback and app/auth/confirm send.
 */
export function authErrorMessage(error: string | string[] | undefined) {
  switch (error) {
    case "no_code":
      return "Sign-in stopped before it finished.";
    case "exchange_failed":
      return "Your sign-in may have expired.";
    case "profile_creation_failed":
    case "Account setup failed":
      return "We couldn't set up your account.";
    case "Email confirmation failed":
      return "The link in your email may have expired.";
    case "No token hash or type":
      return "The link in your email is incomplete.";
    default:
      return "Try signing in again.";
  }
}
