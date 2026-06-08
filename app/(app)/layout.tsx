import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import AppShell from '@/components/layout/AppShell'

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // Fetch both profile and trip member
  const [profileResult, memberResult] = await Promise.all([
    supabase.from('profiles').select('status').eq('id', user.id).single(),
    supabase
      .from('trip_members')
      .select('role, trip_id')
      .eq('user_id', user.id)
      .single()
  ])

  const profile = profileResult.data
  const member = memberResult.data

  if (!profile || profile.status !== 'active') {
    redirect(`/pending-approval?status=${profile?.status ?? 'pending'}`)
  }

  if (!member) {
    redirect('/login?error=not_member')
  }

  return <AppShell tripId={member.trip_id} userRole={member.role}>{children}</AppShell>
}
