-- ============================================================
-- TaiSync Database Migration
-- Migration 006: Fix Member Approval Flow
-- ============================================================
-- Problem 1: log_user_management_action uses auth.uid() but is called via the
--   service-role client which has no user JWT context, so auth.uid() = NULL and
--   the executor check throws an exception (silently ignored in the server action).
-- Problem 2: The profiles UPDATE RLS policy blocks all non-self updates, including
--   service-role clients (service role bypasses RLS, but this creates a mismatch
--   where realtime events may not fire for some subscriber contexts).
-- Fix: Add an explicit p_executor_id parameter to log_user_management_action,
--   and create a SECURITY DEFINER update_profile_status RPC that performs the
--   profile status update with all business rule checks embedded in the DB.
-- ============================================================

-- 1. Update log_user_management_action to accept an explicit executor_id parameter
--    instead of relying on auth.uid() (which is NULL when called via service role).
CREATE OR REPLACE FUNCTION public.log_user_management_action(
  p_target_user_id  UUID,
  p_action          public.audit_action,
  p_prev_status     public.profile_status,
  p_new_status      public.profile_status,
  p_prev_role       public.member_role,
  p_new_role        public.member_role,
  p_reason          TEXT,
  p_executor_id     UUID DEFAULT NULL  -- NEW: explicit executor, falls back to auth.uid()
)
RETURNS VOID AS $$
DECLARE
  v_executor UUID;
BEGIN
  -- Resolve effective executor: prefer explicit param, fall back to auth.uid()
  v_executor := COALESCE(p_executor_id, auth.uid());

  IF v_executor IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: executor identity could not be determined.';
  END IF;

  -- Verify executor role (must be active owner or admin)
  IF NOT EXISTS (
    SELECT 1 FROM public.trip_members tm
    JOIN public.profiles p ON p.id = tm.user_id
    WHERE tm.user_id = v_executor AND tm.role IN ('owner', 'admin') AND p.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Unauthorized: only active owners or admins can write to user management audit trail.';
  END IF;

  INSERT INTO public.user_management_audit (
    target_user_id,
    performed_by,
    action,
    previous_status,
    new_status,
    previous_role,
    new_role,
    reason
  ) VALUES (
    p_target_user_id,
    v_executor,
    p_action,
    p_prev_status,
    p_new_status,
    p_prev_role,
    p_new_role,
    p_reason
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- 2. Add update_profile_status SECURITY DEFINER RPC
--    This allows the regular (anon-key) client to update profile statuses when the
--    calling user is an active owner or admin, bypassing the restrictive RLS UPDATE
--    policy while keeping business rules in the database layer.
CREATE OR REPLACE FUNCTION public.update_profile_status(
  p_target_user_id  UUID,
  p_new_status      public.profile_status,
  p_executor_id     UUID,
  p_reason          TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_executor_role   public.member_role;
  v_target_role     public.member_role;
  v_prev_status     public.profile_status;
  v_action_name     public.audit_action;
BEGIN
  -- 1. Verify executor is active and has management role
  SELECT tm.role INTO v_executor_role
  FROM public.trip_members tm
  JOIN public.profiles p ON p.id = tm.user_id
  WHERE tm.user_id = p_executor_id AND p.status = 'active'
    AND tm.role IN ('owner', 'admin')
  LIMIT 1;

  IF v_executor_role IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: only active owners or admins can update user status.');
  END IF;

  -- 2. Cannot modify yourself (executor self-protection)
  IF p_target_user_id = p_executor_id AND v_executor_role = 'owner' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Owners cannot change their own status.');
  END IF;

  -- 3. Get target profile details
  SELECT p.status, tm.role INTO v_prev_status, v_target_role
  FROM public.profiles p
  LEFT JOIN public.trip_members tm ON tm.user_id = p.id
  WHERE p.id = p_target_user_id
  LIMIT 1;

  IF v_prev_status IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Target user not found.');
  END IF;

  -- 4. Admin cannot modify owner accounts
  IF v_executor_role = 'admin' AND v_target_role = 'owner' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admins cannot modify the Owner account.');
  END IF;

  -- 5. Determine audit action
  IF p_new_status = 'active' THEN
    v_action_name := CASE WHEN v_prev_status = 'pending' THEN 'approve_user' ELSE 'activate_user' END;
  ELSE
    v_action_name := 'deactivate_user';
  END IF;

  -- 6. Perform the status update
  UPDATE public.profiles
  SET
    status      = p_new_status,
    approved_at = CASE WHEN p_new_status = 'active' AND v_prev_status = 'pending' THEN now() ELSE approved_at END,
    approved_by = CASE WHEN p_new_status = 'active' AND v_prev_status = 'pending' THEN p_executor_id ELSE approved_by END
  WHERE id = p_target_user_id;

  -- 7. Write audit trail
  INSERT INTO public.user_management_audit (
    target_user_id,
    performed_by,
    action,
    previous_status,
    new_status,
    previous_role,
    new_role,
    reason
  ) VALUES (
    p_target_user_id,
    p_executor_id,
    v_action_name,
    v_prev_status,
    p_new_status,
    NULL,
    NULL,
    p_reason
  );

  RETURN jsonb_build_object('success', true);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
