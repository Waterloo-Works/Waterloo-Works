import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { readSupabasePublicEnv, authCookieOptions } from '@/utils/supabase/env'
import { visitorAuth } from '@/utils/supabase/visitorAuth'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabaseEnv = readSupabasePublicEnv()
  // Missing public env must not throw inside middleware (that 500s every route,
  // including static pages). Continue the request as signed-out.
  if (!supabaseEnv) {
    return supabaseResponse
  }

  const visitor = visitorAuth(request.headers.get('cf-connecting-ip'))

  // With Fluid compute, don't put this client in a global environment
  // variable. Always create a new one on each request.
  const supabase = createServerClient(
    supabaseEnv.url,
    supabaseEnv.anonKey,
    {
      global: { fetch: visitor.fetch },
      cookieOptions: authCookieOptions(supabaseEnv.url),
      cookies: visitor.cookies({
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
        hide(names) {
          names.forEach(name => request.cookies.set(name, ''))
          supabaseResponse = NextResponse.next({
            request,
          })
        },
      }),
    }
  )

  // Do not run code between createServerClient and
  // supabase.auth.getClaims(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  // IMPORTANT: If you remove getClaims() and you use server-side rendering
  // with the Supabase client, your users may be randomly logged out.
  const { data } = await supabase.auth.getClaims()
  const user = data?.claims

  // Don't redirect to login - let pages handle auth themselves
  // This prevents unwanted redirects from localhost:3000 to /auth/login

  // IMPORTANT: You *must* return the supabaseResponse object as it is.
  // If you're creating a new response object with NextResponse.next() make sure to:
  // 1. Pass the request in it, like so:
  //    const myNewResponse = NextResponse.next({ request })
  // 2. Copy over the cookies, like so:
  //    myNewResponse.cookies.setAll(supabaseResponse.cookies.getAll())
  // 3. Change the myNewResponse object to fit your needs, but avoid changing
  //    the cookies!
  // 4. Finally:
  //    return myNewResponse
  // If this is not done, you may be causing the browser and server to go out
  // of sync and terminate the user's session prematurely!

  return supabaseResponse
}
