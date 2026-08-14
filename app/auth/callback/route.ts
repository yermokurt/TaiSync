import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const safeDestination = (value: string | null) => value && value.startsWith('/') && !value.startsWith('//') ? value : null

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const requestedNext = safeDestination(url.searchParams.get('next'))
  const loginError = new URL('/login?error=auth_callback', url.origin)

  if (!code) return NextResponse.redirect(loginError)

  const supabase = await createClient()
  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) return NextResponse.redirect(loginError)

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(loginError)

  const { data: profile } = await supabase
    .from('profiles')
    .select('status')
    .eq('id', user.id)
    .single()

  if (profile?.status === 'active') {
    return NextResponse.redirect(new URL(requestedNext ?? '/dashboard', url.origin))
  }

  // An unavailable profile must never turn into protected access.
  return NextResponse.redirect(new URL('/pending-approval', url.origin))
}
