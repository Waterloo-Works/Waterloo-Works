// The middleware sends this in place of the page, with no stylesheet, so its colors copy app/globals.css's
// background, foreground and primary, light then dark.
const outagePage = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Post unavailable | Waterloo</title>
<style>
:root { color-scheme: light dark; --page: hsl(42 100% 99%); --text: hsl(27 18% 13%); --button: hsl(22 14% 16%); --label: #fff }
@media (prefers-color-scheme: dark) { :root { --page: hsl(28 12% 11%); --text: hsl(28 22% 92%); --button: hsl(18 32% 65%); --label: var(--page) } }
body { margin: 0; padding: 136px 24px; text-align: center; background: var(--page); color: var(--text); font-family: Arial, sans-serif }
h1 { margin: 0 0 32px; font: 400 48px/1 Georgia, serif; letter-spacing: -0.04em; text-wrap: balance }
a { display: inline-block; border-radius: 99px; padding: 10px 20px; background: var(--button); color: var(--label); text-decoration: none }
</style>
</head>
<body>
<h1>We couldn’t load this post</h1>
<a href="">Try again</a>
</body>
</html>`;

const postUnavailable = () =>
  new Response(outagePage, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "60" },
  });

/**
 * Decides a blog address's status before the page streams: "missing" for no public post, a 503 when the lookup fails
 * twice, and null when the page should answer. The page's own notFound() or error would answer 200, because the shell
 * streams its loading view first. The middleware has no database client, so it asks the site's own lookup.
 */
export async function blogAnswer(request: Request, ask: (url: URL) => Promise<Response>): Promise<"missing" | Response | null> {
  const url = new URL(request.url);
  const slug = /^\/blog\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  if (!slug || !["GET", "HEAD"].includes(request.method)) return null;
  const lookup = new URL("/api/blog/" + slug, url);
  for (let tries = 0; tries < 2; tries++) {
    try {
      const { status } = await ask(lookup);
      if (status === 204) return null;
      if (status === 404) return "missing";
    } catch {
      // A call that fails is as uncertain as an error answer.
    }
  }
  return postUnavailable();
}
