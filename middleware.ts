import { updateSession } from '@/utils/supabase/middleware'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  // Keep sign-in and its PKCE cookie on the single approved callback origin.
  if (process.env.NEXT_PUBLIC_IS_PREVIEW && request.nextUrl.pathname === "/login" &&
      request.nextUrl.hostname.endsWith(".workers.dev")) {
    const target = new URL(process.env.NEXT_PUBLIC_APP_URL!)
    target.pathname = request.nextUrl.pathname
    target.search = request.nextUrl.search
    return NextResponse.redirect(target, 307)
  }
  return await updateSession(request)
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
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
