import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import DashboardClient from './dashboard-client'

export const metadata = { title: 'Dashboard | TaiSync' }

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [profileResult, memberResult, tripResult, activitiesResult, expensesResult, notificationsResult, feedResult] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('trip_members').select('*, profile:profiles!user_id(*)').eq('user_id', user.id).single(),
    supabase.from('trip').select('*').single(),
    // Today's day activities
    supabase.from('itinerary_activities').select('*, place:places(*), day:itinerary_days!inner(*)').order('sort_order').limit(5),
    supabase.from('expenses').select('*, paid_by_profile:profiles!expenses_paid_by_fkey(*)').order('created_at', { ascending: false }).limit(5),
    supabase.from('notifications').select('*', { count: 'exact', head: true }).eq('read', false),
    supabase.from('notifications').select('*, created_by_profile:profiles!notifications_created_by_fkey(*)').order('created_at', { ascending: false }).limit(10),
  ])

  const allMembers = await supabase.from('trip_members').select('*, profile:profiles!user_id(*)').eq('trip_id', memberResult.data?.trip_id ?? '')

  return (
    <DashboardClient
      profile={profileResult.data}
      tripMember={memberResult.data}
      trip={tripResult.data}
      recentActivities={activitiesResult.data ?? []}
      recentExpenses={expensesResult.data ?? []}
      members={allMembers.data ?? []}
      unreadCount={notificationsResult.count ?? 0}
      recentNotifications={feedResult.data ?? []}
    />
  )
}
