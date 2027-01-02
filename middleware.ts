import { cacheCookie, cacheResetLifetime, cacheVersion } from "@/lib/browserCache"
import { draftPath } from "@/lib/drafts/config"
import { draftGuide } from "@/lib/drafts/guide"
import { guideResponse, guideVary, wantsMarkdown } from "@/lib/agentGuide"
import { blogAnswer, listingAnswer } from "@/lib/blogAddress"
import { updateSession } from '@/utils/supabase/middleware'
import { getCloudflareContext } from "@opennextjs/cloudflare"
import { NextResponse, type NextRequest } from 'next/server'

// The Worker calls itself through its binding, so no Cloudflare rule on the public address can stop the call.
function askSite(url: URL): Promise<Response> {
  let site: { fetch: typeof fetch } | undefined
  try {
    site = (getCloudflareContext().env as { WORKER_SELF_REFERENCE?: { fetch: typeof fetch } }).WORKER_SELF_REFERENCE
  } catch {
    // Node's server has no bindings.
  }
  return site ? site.fetch(url) : fetch(url)
}

export async function middleware(request: NextRequest) {
  // Keep old preview links working while using a single origin for sign-in.
  if (process.env.NEXT_PUBLIC_IS_PREVIEW && request.nextUrl.hostname === "preview.waterloo.works") {
    const target = new URL(process.env.NEXT_PUBLIC_APP_URL!)
    target.pathname = request.nextUrl.pathname
    target.search = request.nextUrl.search
    return NextResponse.redirect(target, 307)
  }

  // Keep sign-in and its PKCE cookie on the single approved callback origin.
  if (process.env.NEXT_PUBLIC_IS_PREVIEW && request.nextUrl.pathname === "/login" &&
      request.nextUrl.hostname.endsWith(".workers.dev")) {
    const target = new URL(process.env.NEXT_PUBLIC_APP_URL!)
    target.pathname = request.nextUrl.pathname
    target.search = request.nextUrl.search
    return NextResponse.redirect(target, 307)
  }
  const path = request.nextUrl.pathname
  if (path === "/jobs/core" || path === "/jobs/core/") {
    return NextResponse.redirect(new URL("/job-search?ref=waterloo.app", request.url), 308)
  }
  if (path === "/jobs.md" || path.startsWith("/api/jobs/") && path.endsWith(".md")) return NextResponse.next()
  if (path === "/api/mcp" || path.startsWith("/share/") || path === "/agents.md" || path === "/mcp") return NextResponse.next()
  if (path === "/agents" && wantsMarkdown(request)) return guideResponse(request)
  // Next's trailing-slash redirect is off, so both spellings reach the draft page.
  const page = path.replace(/\/$/, "")
  const draft = page === draftPath()
  // The page's own notFound() would answer 200, because the shell streams its loading view first.
  if (page === "/draft-job" && !draft) return NextResponse.rewrite(new URL("/_not-found", request.url))
  const answer = await blogAnswer(request, askSite) ?? await listingAnswer(request, askSite)
  if (answer) return answer === "missing" ? NextResponse.rewrite(new URL("/_not-found", request.url)) : answer
  if (draft && wantsMarkdown(request)) return draftGuide(request)
  const response = await updateSession(request)
  const maxAge = cacheResetLifetime(request, request.cookies.get(cacheCookie)?.value)
  if (maxAge > 0) {
    response.headers.set("Clear-Site-Data", '"cache"')
    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate")
    response.cookies.set(cacheCookie, cacheVersion, {
      httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge,
    })
  }
  if (draft) {
    response.headers.append("Vary", guideVary)
    response.headers.set("Cache-Control", "private, no-store, no-transform")
    response.headers.set("Referrer-Policy", "no-referrer")
    response.headers.append("Link", "<" + page + '?format=md>; rel="alternate"; type="text/markdown"')
  }
  if (path === "/agents") {
    response.headers.append("Vary", guideVary)
    response.headers.append("Link", '</agents.md>; rel="alternate"; type="text/markdown"')
  }
  return response
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - images - .svg, .png, .jpg, .jpeg, .gif, .webp
     * Feel free to modify this pattern to include more paths.
     * A public address may end like an image, so those pages are matched on their own.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    '/blog/:slug',
    '/jobs/:id',
    '/companies/:slug',
    '/companies/:slug/jobs/:id',
    '/resources/:slug',
    '/resources/category/:name',
    '/resources/tag/:name',
  ],
}
