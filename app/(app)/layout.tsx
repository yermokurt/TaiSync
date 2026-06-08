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

  // Check if user is a trip member
  const { data: member } = await supabase
    .from('trip_members')
    .select('role, trip_id')
    .eq('user_id', user.id)
    .single()

  if (!member) {
    redirect('/login?error=not_member')
  }

  return <AppShell tripId={member.trip_id} userRole={member.role}>{children}</AppShell>
}
