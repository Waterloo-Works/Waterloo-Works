// The URL parser accepts "https:/host" and "mailto:" with no address. Jobs can open neither.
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
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(new URL(value).pathname);
    } catch {
      return false;
    }
  }
  return false;
}
