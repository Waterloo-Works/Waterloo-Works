// The URL parser accepts "https:/host" and "mailto:" with no address. Jobs can open neither.
function mailAddress(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(value);
}

export function usableApplicationLink(value: string) {
  if (/^https?:\/\//i.test(value)) {
    try {
      return /^https?:\/\/[^/?#\s]/i.test(value) && new URL(value).hostname.length > 0;
    } catch {
      return false;
    }
  }
  if (/^mailto:/i.test(value)) {
    try {
      const recipients = new URL(value).pathname.split(",").map(part => part.trim()).filter(Boolean);
      return recipients.length > 0 && recipients.every(mailAddress);
    } catch {
      return false;
    }
  }
  return false;
}
