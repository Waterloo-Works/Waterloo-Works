export type MailStep = "configuration" | "prepare" | "limits" | "send";

// Accept new Cloudflare identifiers without allowing addresses, digits or free text in the log.
const sendErrorCode = /^E_[A-Z][A-Z_]{0,59}$/;

export function mailFailureLog(
  step: MailStep, error?: unknown, event: "auth_mail_failed" | "directory_mail_failed" = "auth_mail_failed",
) {
  const code = step === "send" && typeof error === "object" && error !== null && "code" in error
    ? error.code : undefined;
  return {
    event,
    step,
    cloudflareCode: typeof code === "string" && sendErrorCode.test(code) ? code : null,
  };
}
