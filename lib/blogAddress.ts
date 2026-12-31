/**
 * True when a blog address names no public post, so the middleware can answer 404. The page's own notFound() would
 * answer 200, because the shell streams its loading view first. The middleware has no database client, so it asks the
 * site's own lookup. If that fails, the page decides.
 */
export async function unknownBlogPost(request: Request, ask: (url: URL) => Promise<Response>): Promise<boolean> {
  const url = new URL(request.url);
  const slug = /^\/blog\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  if (!slug || !["GET", "HEAD"].includes(request.method)) return false;
  try {
    return (await ask(new URL("/api/blog/" + slug, url))).status === 404;
  } catch {
    return false;
  }
}
