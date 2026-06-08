import { createClient } from '@/lib/supabase/server'
import type { MemberRole } from '@/lib/types'

/**
 * Fetches the user's role from the trip_members table in the database.
 * This is executed server-side and checks the DB directly for security.
 */
export async function getUserRole(userId: string): Promise<MemberRole | null> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('trip_members')
      .select('role, profiles!inner(status)')
      .eq('user_id', userId)
      .single()

    if (error || !data) {
      return null
    }

    const profiles = data.profiles as any
    if (profiles?.status !== 'active') {
      return null
    }

    return data.role as MemberRole
  } catch {
    return null
  }
}

/**
 * Checks if the specified user is the Owner.
 */
export async function isOwner(userId: string): Promise<boolean> {
  const role = await getUserRole(userId)
  return role === 'owner'
}

/**
 * Checks if the specified user is an Admin.
 */
export async function isAdmin(userId: string): Promise<boolean> {
  const role = await getUserRole(userId)
  return role === 'admin'
}

/**
 * Checks if the user is either the Owner or an Admin,
 * which grants them user management and approval capabilities.
 */
export async function hasManagementAccess(userId: string): Promise<boolean> {
  const role = await getUserRole(userId)
  return role === 'owner' || role === 'admin'
}
