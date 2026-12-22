export function getFaviconUrl(websiteUrl: string | null | undefined): string | null {
  const website = websiteUrl?.trim();
  if (!website) return null;

  const url = URL.parse(/^[a-z][a-z\d+.-]*:\/\//i.test(website) ? website : `https://${website}`);
  if (!url || !["https:", "http:"].includes(url.protocol) || !url.hostname.includes(".")) return null;

  const favicon = new URL("https://www.google.com/s2/favicons");
  favicon.searchParams.set("domain", url.hostname);
  favicon.searchParams.set("sz", "64");
  return favicon.href;
}
