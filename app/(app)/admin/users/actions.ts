'use server'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import type { ProfileStatus, MemberRole } from '@/lib/types'

/**
 * Helper to retrieve executor details and verify active management access (owner/admin)
 */
async function verifyManagementAccess() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { authorized: false, error: 'Unauthenticated.' }
  }

  // Look up profile status to ensure executor is active
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('status')
    .eq('id', user.id)
    .single()

  if (profileError || !profile || profile.status !== 'active') {
    return { authorized: false, error: 'Executor account is not active.' }
  }

  // Look up role in trip_members directly from DB (bypass client context)
  const { data: member, error: memberError } = await supabase
    .from('trip_members')
    .select('role')
    .eq('user_id', user.id)
    .single()

  if (memberError || !member) {
    return { authorized: false, error: 'Not a member of the trip.' }
  }

  return {
    authorized: member.role === 'owner' || member.role === 'admin',
    executorId: user.id,
    executorRole: member.role as MemberRole,
  }
}

/**
 * Updates a user's profile status and writes an audit log.
 * Admins and Owners can update status. Admins cannot modify owners.
 */
export async function updateUserStatusAction(
  targetUserId: string,
  newStatus: ProfileStatus,
  reason?: string
) {
  try {
    const authResult = await verifyManagementAccess()
    if (!authResult.authorized || !authResult.executorId || !authResult.executorRole) {
      return { success: false, error: authResult.error || 'Unauthorized.' }
    }

    const { executorId, executorRole } = authResult

    const supabase = await createClient()
    const adminClient = await createServiceClient()

    // 1. Get target profile and trip member details
    const [targetProfileResult, targetMemberResult] = await Promise.all([
      supabase.from('profiles').select('status, email').eq('id', targetUserId).single(),
      supabase.from('trip_members').select('role').eq('user_id', targetUserId).single(),
    ])

    if (targetProfileResult.error || !targetProfileResult.data) {
      return { success: false, error: 'Target user not found.' }
    }

    const previousStatus = targetProfileResult.data.status as ProfileStatus
    const targetRole = targetMemberResult.data?.role as MemberRole | undefined

    // 2. Owner self-protection
    if (targetUserId === executorId && executorRole === 'owner') {
      return { success: false, error: 'Owners cannot change their own status.' }
    }

    // 3. Admin restrictions: Admins cannot deactivate or modify owners
    if (executorRole === 'admin' && targetRole === 'owner') {
      return { success: false, error: 'Admins cannot modify the Owner account.' }
    }

    // 4. Update status and log audit using service client
    const updateData: any = { status: newStatus }
    
    // Set approval metadata if status transitions to active
    if (newStatus === 'active' && previousStatus === 'pending') {
      updateData.approved_at = new Date().toISOString()
      updateData.approved_by = executorId
    }

    const { error: updateError } = await adminClient
      .from('profiles')
      .update(updateData)
      .eq('id', targetUserId)

    if (updateError) {
      return { success: false, error: updateError.message }
    }

    // Explicitly update status in auth.users user_metadata to prevent JWT lag
    await adminClient.auth.admin.updateUserById(targetUserId, {
      user_metadata: { status: newStatus }
    })

    // Determine audit action name
    let actionName = 'deactivate_user'
    if (newStatus === 'active') {
      actionName = previousStatus === 'pending' ? 'approve_user' : 'activate_user'
    }

    // Write audit log using SECURITY DEFINER RPC helper (Phase 3.1.3 Hardening)
    const { error: auditError } = await adminClient.rpc('log_user_management_action', {
      p_target_user_id: targetUserId,
      p_action: actionName,
      p_prev_status: previousStatus,
      p_new_status: newStatus,
      p_prev_role: null,
      p_new_role: null,
      p_reason: reason || null,
    })

    if (auditError) {
      console.error('Audit Log Error:', auditError.message)
    }

    revalidatePath('/admin/users')
    revalidatePath('/settings')

    return { success: true }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Server error occurred' }
  }
}

/**
 * Updates a user's role and writes an audit log.
 * Only accessible by Owners. Owners cannot demote themselves.
 */
export async function updateUserRoleAction(
  targetUserId: string,
  newRole: MemberRole,
  reason?: string
) {
  try {
    const authResult = await verifyManagementAccess()
    if (!authResult.authorized || !authResult.executorId || !authResult.executorRole) {
      return { success: false, error: authResult.error || 'Unauthorized.' }
    }

    const { executorId, executorRole } = authResult

    // Role changes are strictly owner-only
    if (executorRole !== 'owner') {
      return { success: false, error: 'Only the Owner can manage user roles.' }
    }

    const supabase = await createClient()
    const adminClient = await createServiceClient()

    // 1. Get target member details
    const { data: targetMember, error: targetError } = await supabase
      .from('trip_members')
      .select('trip_id, role')
      .eq('user_id', targetUserId)
      .single()

    if (targetError || !targetMember) {
      return { success: false, error: 'Target member not found.' }
    }

    const previousRole = targetMember.role as MemberRole

    // 2. Owner self-protection
    if (targetUserId === executorId) {
      return { success: false, error: 'Owners cannot demote themselves.' }
    }

    // 3. Update role (using transfer_ownership RPC for owner changes, direct updates for others)
    let updateError;
    if (newRole === 'owner') {
      const { error } = await adminClient.rpc('transfer_ownership', {
        p_trip_id: targetMember.trip_id,
        p_new_owner_id: targetUserId
      })
      updateError = error
    } else {
      const { error } = await adminClient
        .from('trip_members')
        .update({ role: newRole })
        .eq('user_id', targetUserId)
      updateError = error
    }

    if (updateError) {
      return { success: false, error: updateError.message }
    }

    // Explicitly update metadata in auth.users user_metadata to prevent JWT lag
    await adminClient.auth.admin.updateUserById(targetUserId, {
      user_metadata: { role: newRole }
    })

    if (newRole === 'owner') {
      // Sync demoted owner's JWT metadata
      await adminClient.auth.admin.updateUserById(executorId, {
        user_metadata: { role: 'admin' }
      })
    }

    // Determine audit action name
    const actionName = newRole === 'admin' ? 'promote_admin' : 'demote_admin'

    // Write audit log using SECURITY DEFINER RPC helper (Phase 3.1.3 Hardening)
    const { error: auditError } = await adminClient.rpc('log_user_management_action', {
      p_target_user_id: targetUserId,
      p_action: actionName,
      p_prev_status: null,
      p_new_status: null,
      p_prev_role: previousRole,
      p_new_role: newRole,
      p_reason: reason || null,
    })

    if (auditError) {
      console.error('Audit Log Error:', auditError.message)
    }

    revalidatePath('/admin/users')
    revalidatePath('/settings')

    return { success: true }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Server error occurred' }
  }
}

/**
 * Creates a new user/member directly from the admin panel
 */
export async function createMemberAction(
  email: string,
  password?: string,
  fullName?: string,
  role: MemberRole = 'member',
  status: ProfileStatus = 'active'
) {
  try {
    const authResult = await verifyManagementAccess()
    if (!authResult.authorized || !authResult.executorId || !authResult.executorRole) {
      return { success: false, error: authResult.error || 'Unauthorized.' }
    }

    const { executorId, executorRole } = authResult

    // Only owners can create admins or owners. Admins can only create regular members.
    if (executorRole !== 'owner' && (role === 'admin' || role === 'owner')) {
      return { success: false, error: 'Only the Owner can create admin accounts.' }
    }

    const adminClient = await createServiceClient()

    // Create user in Auth
    const { data: authUser, error: authError } = await adminClient.auth.admin.createUser({
      email: email.trim(),
      password: password || 'Welcome123!', // default initial password if not provided
      email_confirm: true,
      user_metadata: {
        full_name: fullName?.trim() || 'TaiSync Traveler',
        status: status,
        role: role
      }
    })

    if (authError || !authUser?.user) {
      return { success: false, error: authError?.message || 'Failed to create user in Auth system.' }
    }

    // Write audit log
    const { error: auditError } = await adminClient.rpc('log_user_management_action', {
      p_target_user_id: authUser.user.id,
      p_action: 'approve_user',
      p_prev_status: 'pending',
      p_new_status: status,
      p_prev_role: null,
      p_new_role: role,
      p_reason: `User created directly by Administrator (Executor: ${executorId})`,
    })

    if (auditError) {
      console.error('Audit Log Error:', auditError.message)
    }

    revalidatePath('/admin/users')
    revalidatePath('/settings')

    return { success: true }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Server error occurred' }
  }
}
