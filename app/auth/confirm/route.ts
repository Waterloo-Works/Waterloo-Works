import { saveAccount } from '@/lib/auth/account'
import { createClient } from '@/utils/supabase/server'
import { afterLogin } from '@/lib/auth/provision-user'
import { PUBLIC_APP_URL } from '@/lib/config'
import { type EmailOtpType } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import { type NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const token_hash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const next = afterLogin(PUBLIC_APP_URL, searchParams.get('next'))

  if (token_hash && type) {
    const supabase = await createClient()

    const { data, error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    })
    if (!error) {
      if (data.user && data.session) {
        try {
          await saveAccount(data.user)
        } catch (err) {
          console.error('Email confirmation provisioning failed', err instanceof Error ? err.name : 'database')
          await supabase.auth.signOut({ scope: 'local' })
          redirect('/auth/error?error=Account%20setup%20failed')
        }
      }
      redirect(next.href)
    } else {
      // redirect the user to an error page with some instructions
      redirect('/auth/error?error=Email%20confirmation%20failed')
    }
  }

  // redirect the user to an error page with some instructions
  redirect(`/auth/error?error=No token hash or type`)
}
