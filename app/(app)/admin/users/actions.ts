'use server'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import type { ProfileStatus, MemberRole } from '@/lib/types'

const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Server error occurred'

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
 * Delegates to the update_profile_status SECURITY DEFINER RPC so that all
 * business-rule checks (owner protection, admin restrictions, audit trail)
 * run atomically inside the database and realtime events fire correctly.
 */
export async function updateUserStatusAction(
  targetUserId: string,
  newStatus: ProfileStatus,
  reason?: string
) {
  try {
    const authResult = await verifyManagementAccess()
    if (!authResult.authorized) {
      return { success: false, error: authResult.error || 'Unauthorized.' }
    }

    // Use the regular supabase client (not service role) so realtime events fire
    // under the proper user context. The RPC is SECURITY DEFINER so it can UPDATE
    // the profiles row bypassing RLS.
    const supabase = await createClient()

    const { data: rpcResult, error: rpcError } = await supabase.rpc('update_profile_status', {
      p_target_user_id: targetUserId,
      p_new_status: newStatus,
      p_reason: reason ?? null,
    })

    if (rpcError) {
      return { success: false, error: rpcError.message }
    }

    // The RPC returns { success: boolean, error?: string }
    const result = rpcResult as { success: boolean; error?: string }
    if (!result?.success) {
      return { success: false, error: result?.error ?? 'Failed to update status.' }
    }

    // Sync the new status to auth.users JWT metadata so the user's next page load
    // picks up the change without requiring a sign-out/sign-in cycle.
    const adminClient = await createServiceClient()
    await adminClient.auth.admin.updateUserById(targetUserId, {
      user_metadata: { status: newStatus },
    })

    revalidatePath('/admin/users')
    revalidatePath('/settings')

    return { success: true }
  } catch (err: unknown) {
    return { success: false, error: errorMessage(err) }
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
      const { error } = await supabase.rpc('transfer_ownership', {
        p_trip_id: targetMember.trip_id,
        p_new_owner_id: targetUserId
      })
      updateError = error
    } else {
      const { error } = await supabase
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
    // Pass executor ID explicitly because the service-role client has no auth.uid() context.
    const { error: auditError } = await adminClient.rpc('log_user_management_action', {
      p_target_user_id: targetUserId,
      p_action: actionName,
      p_prev_status: null,
      p_new_status: null,
      p_prev_role: previousRole,
      p_new_role: newRole,
      p_reason: reason || null,
      p_executor_id: executorId,
    })

    if (auditError) {
      console.error('Audit Log Error:', auditError.message)
    }

    revalidatePath('/admin/users')
    revalidatePath('/settings')

    return { success: true }
  } catch (err: unknown) {
    return { success: false, error: errorMessage(err) }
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
    if (role === 'owner') {
      return { success: false, error: 'Create the member first, then use ownership transfer.' }
    }

    const adminClient = await createServiceClient()

    // Create user in Auth
    const { data: authUser, error: authError } = await adminClient.auth.admin.createUser({
      email: email.trim(),
      password: password || 'Welcome123!', // default initial password if not provided
      email_confirm: true,
      user_metadata: {
        full_name: fullName?.trim() || 'TaiSync Traveler',
      }
    })

    if (authError || !authUser?.user) {
      return { success: false, error: authError?.message || 'Failed to create user in Auth system.' }
    }

    // The signup trigger deliberately ignores authorization metadata. Apply an
    // admin-created user's requested status and role through manager-authenticated
    // paths after the account exists.
    const supabase = await createClient()
    if (status !== 'pending') {
      const { data: statusResult, error: statusError } = await supabase.rpc('update_profile_status', {
        p_target_user_id: authUser.user.id,
        p_new_status: status,
        p_reason: 'Account created by a manager.',
      })
      if (statusError || !statusResult?.success) {
        console.error('New member status update failed:', statusError?.message ?? statusResult?.error)
        return { success: false, error: 'Account was created, but its approval status could not be set.' }
      }
    }

    if (role !== 'member') {
      const { error: roleError } = await supabase
        .from('trip_members')
        .update({ role })
        .eq('user_id', authUser.user.id)
      if (roleError) {
        console.error('New member role update failed:', roleError.message)
        return { success: false, error: 'Account was created, but its role could not be set.' }
      }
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
      p_executor_id: executorId,
    })

    if (auditError) {
      console.error('Audit Log Error:', auditError.message)
    }

    revalidatePath('/admin/users')
    revalidatePath('/settings')

    return { success: true }
  } catch (err: unknown) {
    return { success: false, error: errorMessage(err) }
  }
}
