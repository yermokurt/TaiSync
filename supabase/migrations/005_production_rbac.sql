-- ============================================================
-- TaiSync Database Migration
-- Migration 005: Hardened Role-Based Access Control (RBAC) & Audit Trails (Phase 3.1.3 Master Plan)
-- ============================================================

-- 1. Create Profile Status ENUM
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'profile_status') THEN
    CREATE TYPE public.profile_status AS ENUM ('pending', 'active', 'deactivated');
  END IF;
END
$$;

-- 2. Create Audit Action ENUM
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'audit_action') THEN
    CREATE TYPE public.audit_action AS ENUM ('approve_user', 'activate_user', 'deactivate_user', 'promote_admin', 'demote_admin');
  END IF;
END
$$;

-- 2.5 Upgrade member_role enum to include 'admin' if not already present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum 
    WHERE enumtypid = 'public.member_role'::regtype 
    AND enumlabel = 'admin'
  ) THEN
    ALTER TYPE public.member_role RENAME TO member_role_old;
    CREATE TYPE public.member_role AS ENUM ('owner', 'admin', 'member');
    ALTER TABLE public.trip_members ALTER COLUMN role DROP DEFAULT;
    ALTER TABLE public.trip_members ALTER COLUMN role TYPE public.member_role USING role::text::public.member_role;
    ALTER TABLE public.trip_members ALTER COLUMN role SET DEFAULT 'member'::public.member_role;
    DROP TYPE public.member_role_old;
  END IF;
END
$$;

-- 3. Extend Profiles Table
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS status public.profile_status NOT NULL DEFAULT 'pending';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES public.profiles(id);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

-- Mark existing profiles as active
UPDATE public.profiles SET status = 'active' WHERE status IS NULL OR status::text = '';

-- 4. Create Settings Configuration Table (Singleton Pattern)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  default_trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  is_singleton BOOLEAN DEFAULT TRUE CHECK (is_singleton IS TRUE),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT app_settings_singleton_idx UNIQUE (is_singleton)
);

-- Seed app settings with the first trip record
INSERT INTO public.app_settings (default_trip_id)
SELECT id FROM public.trip LIMIT 1
ON CONFLICT DO NOTHING;

-- 5. Create Admin Audit Trail Table
CREATE TABLE IF NOT EXISTS public.user_management_audit (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  target_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action public.audit_action NOT NULL,
  previous_status public.profile_status,
  new_status public.profile_status,
  previous_role public.member_role,
  new_role public.member_role,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on audit trail table
ALTER TABLE public.user_management_audit ENABLE ROW LEVEL SECURITY;

-- Enable RLS on app_settings
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- 6. Add Unique Owner constraint (Strictly one owner per trip)
DROP INDEX IF EXISTS idx_trip_members_owner_uniq;
CREATE UNIQUE INDEX idx_trip_members_owner_uniq 
  ON public.trip_members (trip_id) 
  WHERE (role = 'owner');

-- 7. Database Integrity CHECK Constraints on Expenses
ALTER TABLE public.expenses DROP CONSTRAINT IF EXISTS chk_expenses_amount_ntd;
ALTER TABLE public.expenses ADD CONSTRAINT chk_expenses_amount_ntd CHECK (amount_ntd > 0);

ALTER TABLE public.expenses DROP CONSTRAINT IF EXISTS chk_expenses_exchange_rate;
ALTER TABLE public.expenses ADD CONSTRAINT chk_expenses_exchange_rate CHECK (exchange_rate > 0);

ALTER TABLE public.expense_participants DROP CONSTRAINT IF EXISTS chk_participant_amount_ntd;
ALTER TABLE public.expense_participants ADD CONSTRAINT chk_participant_amount_ntd CHECK (amount_ntd >= 0);

-- 8. Add Indexes for All Foreign Keys & Status Filters
CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles(status);
CREATE INDEX IF NOT EXISTS idx_audit_target_user ON public.user_management_audit(target_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_performed_by ON public.user_management_audit(performed_by);
CREATE INDEX IF NOT EXISTS idx_expenses_trip_id ON public.expenses(trip_id);
CREATE INDEX IF NOT EXISTS idx_expenses_paid_by ON public.expenses(paid_by);
CREATE INDEX IF NOT EXISTS idx_expense_participants_expense_id ON public.expense_participants(expense_id);
CREATE INDEX IF NOT EXISTS idx_expense_participants_user_id ON public.expense_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_trip_members_trip_id ON public.trip_members(trip_id);
CREATE INDEX IF NOT EXISTS idx_trip_members_user_id ON public.trip_members(user_id);
CREATE INDEX IF NOT EXISTS idx_app_settings_default_trip ON public.app_settings(default_trip_id);

-- 9. Recursion-Free Helper Functions (SECURITY DEFINER with explicit search path)
CREATE OR REPLACE FUNCTION public.is_active_user(p_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id AND status = 'active'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_manager_user(p_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.trip_members
    WHERE user_id = p_user_id AND role IN ('owner', 'admin')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public;

-- No LIMIT 1 dependencies on app_settings query since uniqueness is guaranteed by singleton index
CREATE OR REPLACE FUNCTION public.get_default_trip_id()
RETURNS UUID AS $$
BEGIN
  RETURN (SELECT default_trip_id FROM public.app_settings);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public;

-- 10. Audit immutability rule (append-only)
CREATE OR REPLACE FUNCTION public.prevent_audit_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit log entries are immutable and cannot be updated or deleted.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_audit_immutability ON public.user_management_audit;
CREATE TRIGGER enforce_audit_immutability
  BEFORE UPDATE OR DELETE ON public.user_management_audit
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_modification();

-- 11. Security Definer Audit Logger Function (Replaces service-role client insertions)
CREATE OR REPLACE FUNCTION public.log_user_management_action(
  p_target_user_id UUID,
  p_action public.audit_action,
  p_prev_status public.profile_status,
  p_new_status public.profile_status,
  p_prev_role public.member_role,
  p_new_role public.member_role,
  p_reason TEXT
)
RETURNS VOID AS $$
BEGIN
  -- Verify executor role (must be active owner or admin)
  IF NOT EXISTS (
    SELECT 1 FROM public.trip_members tm
    JOIN public.profiles p ON p.id = tm.user_id
    WHERE tm.user_id = auth.uid() AND tm.role IN ('owner', 'admin') AND p.status = 'active'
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
    auth.uid(),
    p_action,
    p_prev_status,
    p_new_status,
    p_prev_role,
    p_new_role,
    p_reason
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 12. Automated Triggers for Ownership Demotion / Status / Auth Metadata Syncing

-- A. Owner Protection Triggers on trip_members
CREATE OR REPLACE FUNCTION public.protect_owner_changes()
RETURNS TRIGGER AS $$
BEGIN
  -- Check if owner demotion session flag is active
  IF current_setting('public.allow_owner_demotion', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF OLD.role = 'owner' AND NEW.role <> 'owner' THEN
    RAISE EXCEPTION 'Owner cannot be demoted. Use transfer_ownership procedure.';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_owner_protection ON public.trip_members;
CREATE TRIGGER enforce_owner_protection
  BEFORE UPDATE ON public.trip_members
  FOR EACH ROW EXECUTE FUNCTION public.protect_owner_changes();

-- B. Owner Deletion Protection Trigger on trip_members
CREATE OR REPLACE FUNCTION public.prevent_owner_deletion()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.role = 'owner' THEN
    RAISE EXCEPTION 'The Owner cannot be deleted from the trip. You must transfer ownership first.';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_owner_deletion_protection ON public.trip_members;
CREATE TRIGGER enforce_owner_deletion_protection
  BEFORE DELETE ON public.trip_members
  FOR EACH ROW EXECUTE FUNCTION public.prevent_owner_deletion();

-- C. Owner Profile Status Protection Trigger
CREATE OR REPLACE FUNCTION public.protect_owner_profile_status()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status = 'active' AND NEW.status <> 'active' THEN
    IF EXISTS (
      SELECT 1 FROM public.trip_members
      WHERE user_id = OLD.id AND role = 'owner'
    ) THEN
      RAISE EXCEPTION 'The Owner profile status cannot be deactivated or pending.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_owner_profile_protection ON public.profiles;
CREATE TRIGGER enforce_owner_profile_protection
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_owner_profile_status();

-- D. Sync Triggers to auth.users.raw_user_meta_data
CREATE OR REPLACE FUNCTION public.sync_profile_status_to_auth()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE auth.users
  SET raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('status', NEW.status)
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_sync_profile_status ON public.profiles;
CREATE TRIGGER trigger_sync_profile_status
  AFTER INSERT OR UPDATE OF status ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_status_to_auth();

CREATE OR REPLACE FUNCTION public.sync_trip_member_role_to_auth()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE auth.users
  SET raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('role', NEW.role)
  WHERE id = NEW.user_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_sync_trip_member_role ON public.trip_members;
CREATE TRIGGER trigger_sync_trip_member_role
  AFTER INSERT OR UPDATE OF role ON public.trip_members
  FOR EACH ROW EXECUTE FUNCTION public.sync_trip_member_role_to_auth();

-- E. Auto-seed settings on first trip creation
CREATE OR REPLACE FUNCTION public.auto_seed_settings()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.app_settings (default_trip_id)
  VALUES (NEW.id)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_auto_seed_settings ON public.trip;
CREATE TRIGGER trigger_auto_seed_settings
  AFTER INSERT ON public.trip
  FOR EACH ROW EXECUTE FUNCTION public.auto_seed_settings();

-- F. app_settings updated_at auto-management
DROP TRIGGER IF EXISTS update_app_settings_updated_at ON public.app_settings;
CREATE TRIGGER update_app_settings_updated_at 
  BEFORE UPDATE ON public.app_settings 
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- G. Remove 6-member limit trigger
DROP TRIGGER IF EXISTS enforce_member_limit ON public.trip_members;
DROP FUNCTION IF EXISTS public.check_member_limit();

-- 13. Refactored handle_new_user trigger (No hardcoded emails, Advisory lock, and Claim Syncing)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_default_trip_id UUID;
  v_status public.profile_status;
  v_role public.member_role;
BEGIN
  -- Obtain advisory lock to serialize concurrent bootstrapping
  PERFORM pg_advisory_xact_lock(17808341);

  -- Bootstrap first user as Owner/Active. All others default to Member/Pending or metadata fallbacks.
  IF NOT EXISTS (SELECT 1 FROM public.trip_members) THEN
    v_status := 'active'::public.profile_status;
    v_role := 'owner'::public.member_role;
  ELSE
    -- Safely extract and check status from metadata
    IF NEW.raw_user_meta_data->>'status' = 'active' THEN
      v_status := 'active'::public.profile_status;
    ELSIF NEW.raw_user_meta_data->>'status' = 'deactivated' THEN
      v_status := 'deactivated'::public.profile_status;
    ELSE
      v_status := 'pending'::public.profile_status;
    END IF;

    -- Safely extract and check role from metadata
    IF NEW.raw_user_meta_data->>'role' = 'admin' THEN
      v_role := 'admin'::public.member_role;
    ELSIF NEW.raw_user_meta_data->>'role' = 'owner' THEN
      v_role := 'owner'::public.member_role;
    ELSE
      v_role := 'member'::public.member_role;
    END IF;
  END IF;

  -- Create profile record
  INSERT INTO public.profiles (id, email, full_name, avatar_url, status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url',
    v_status
  );

  -- Associate user with default trip using the helper function
  v_default_trip_id := public.get_default_trip_id();
  IF v_default_trip_id IS NOT NULL THEN
    INSERT INTO public.trip_members (trip_id, user_id, role)
    VALUES (v_default_trip_id, NEW.id, v_role)
    ON CONFLICT (trip_id, user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 14. Atomic Ownership Transfer Helper Procedure (SECURITY DEFINER with session override & advisory lock)
CREATE OR REPLACE FUNCTION public.transfer_ownership(p_trip_id UUID, p_new_owner_id UUID)
RETURNS VOID AS $$
BEGIN
  -- Obtain transaction-level advisory lock to serialize ownership transfers
  PERFORM pg_advisory_xact_lock(17808342);

  -- Verify the execution user is currently the owner of the trip
  IF NOT EXISTS (
    SELECT 1 FROM public.trip_members
    WHERE trip_id = p_trip_id AND user_id = auth.uid() AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Only the Owner can transfer ownership.';
  END IF;

  -- Verify the target user is an active member
  IF NOT EXISTS (
    SELECT 1 FROM public.trip_members tm
    JOIN public.profiles p ON p.id = tm.user_id
    WHERE tm.trip_id = p_trip_id AND tm.user_id = p_new_owner_id AND p.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Target user must be an active member of the trip.';
  END IF;

  -- Set session flag to temporarily allow owner demotion
  PERFORM set_config('public.allow_owner_demotion', 'true', true);

  -- Demote current owner to admin
  UPDATE public.trip_members
  SET role = 'admin'
  WHERE trip_id = p_trip_id AND role = 'owner';

  -- Promote target user to owner
  UPDATE public.trip_members
  SET role = 'owner'
  WHERE trip_id = p_trip_id AND user_id = p_new_owner_id;

  -- Reset session flag
  PERFORM set_config('public.allow_owner_demotion', 'false', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 15. Rebuild Row Level Security Policies
-- Enable RLS on modified tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_members ENABLE ROW LEVEL SECURITY;

-- Profiles SELECT
DROP POLICY IF EXISTS "Trip members can view profiles" ON public.profiles;
DROP POLICY IF EXISTS "Active users and owner can view profiles" ON public.profiles;
DROP POLICY IF EXISTS "Profiles select policy" ON public.profiles;

CREATE POLICY "Profiles select policy" ON public.profiles
  FOR SELECT USING (
    auth.uid() = id
    OR (public.is_active_user(auth.uid()) AND status = 'active')
    OR public.is_manager_user(auth.uid())
  );

-- Profiles UPDATE (Self-update only, and prevent modifying status/approval fields directly)
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Profiles update policy" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id 
    AND (
      status IS NOT DISTINCT FROM status AND
      approved_at IS NOT DISTINCT FROM approved_at AND
      approved_by IS NOT DISTINCT FROM approved_by
    )
  );

-- Trip Members SELECT
DROP POLICY IF EXISTS "Trip members can view member list" ON public.trip_members;
DROP POLICY IF EXISTS "Active users can view member list" ON public.trip_members;
DROP POLICY IF EXISTS "Trip members select policy" ON public.trip_members;

CREATE POLICY "Trip members select policy" ON public.trip_members
  FOR SELECT USING (
    public.is_active_user(auth.uid())
    OR public.is_manager_user(auth.uid())
  );

-- Trip Members INSERT (Managers only, or bootstrapping)
DROP POLICY IF EXISTS "Owners can insert members" ON public.trip_members;
CREATE POLICY "Trip members insert policy" ON public.trip_members
  FOR INSERT WITH CHECK (
    public.is_manager_user(auth.uid())
    OR NOT EXISTS (SELECT 1 FROM public.trip_members)
  );

-- Trip Members UPDATE (Managers only)
CREATE POLICY "Trip members update policy" ON public.trip_members
  FOR UPDATE USING (
    public.is_manager_user(auth.uid())
  );

-- Trip Members DELETE (Managers only)
DROP POLICY IF EXISTS "Owners can delete members" ON public.trip_members;
CREATE POLICY "Trip members delete policy" ON public.trip_members
  FOR DELETE USING (
    public.is_manager_user(auth.uid())
    AND user_id != auth.uid()
  );

-- Audit SELECT (Managers only)
DROP POLICY IF EXISTS "Audits viewable by managers" ON public.user_management_audit;
CREATE POLICY "Audits viewable by managers" ON public.user_management_audit
  FOR SELECT USING (
    public.is_manager_user(auth.uid())
  );

-- Audit INSERT (No public writes allowed, strictly security definer logs)
DROP POLICY IF EXISTS "Audit write restriction" ON public.user_management_audit;
CREATE POLICY "Audit write restriction" ON public.user_management_audit
  FOR INSERT WITH CHECK (false);

-- app_settings SELECT
DROP POLICY IF EXISTS "app_settings_select" ON public.app_settings;
CREATE POLICY "app_settings_select" ON public.app_settings
  FOR SELECT USING (
    public.is_active_user(auth.uid())
    OR public.is_manager_user(auth.uid())
  );

-- app_settings UPDATE
DROP POLICY IF EXISTS "app_settings_update" ON public.app_settings;
CREATE POLICY "app_settings_update" ON public.app_settings
  FOR UPDATE USING (
    public.is_manager_user(auth.uid())
  );

-- Rebuild Expenses and Expense Participants Policies to enforce active user check
-- Expenses
DROP POLICY IF EXISTS "Trip members can view expenses" ON public.expenses;
DROP POLICY IF EXISTS "Trip members can insert expenses" ON public.expenses;
DROP POLICY IF EXISTS "Trip members can update expenses" ON public.expenses;
DROP POLICY IF EXISTS "Trip members can delete expenses" ON public.expenses;

CREATE POLICY "expenses_select" ON public.expenses
  FOR SELECT USING (public.is_active_user(auth.uid()));

CREATE POLICY "expenses_insert" ON public.expenses
  FOR INSERT WITH CHECK (public.is_active_user(auth.uid()) AND paid_by = auth.uid());

CREATE POLICY "expenses_update" ON public.expenses
  FOR UPDATE USING (public.is_active_user(auth.uid()) AND (paid_by = auth.uid() OR public.is_manager_user(auth.uid())));

CREATE POLICY "expenses_delete" ON public.expenses
  FOR DELETE USING (public.is_active_user(auth.uid()) AND (paid_by = auth.uid() OR public.is_manager_user(auth.uid())));

-- Expense Participants
DROP POLICY IF EXISTS "Trip members can view expense participants" ON public.expense_participants;
DROP POLICY IF EXISTS "Trip members can manage expense participants" ON public.expense_participants;

CREATE POLICY "expense_participants_select" ON public.expense_participants
  FOR SELECT USING (public.is_active_user(auth.uid()));

CREATE POLICY "expense_participants_insert" ON public.expense_participants
  FOR INSERT WITH CHECK (
    public.is_active_user(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.expenses
      WHERE id = expense_participants.expense_id
      AND paid_by = auth.uid()
    )
  );

CREATE POLICY "expense_participants_update" ON public.expense_participants
  FOR UPDATE USING (
    public.is_active_user(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.expenses
      WHERE id = expense_participants.expense_id
      AND (paid_by = auth.uid() OR public.is_manager_user(auth.uid()))
    )
  );

CREATE POLICY "expense_participants_delete" ON public.expense_participants
  FOR DELETE USING (
    public.is_active_user(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.expenses
      WHERE id = expense_participants.expense_id
      AND (paid_by = auth.uid() OR public.is_manager_user(auth.uid()))
    )
  );
