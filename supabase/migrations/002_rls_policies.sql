-- ============================================================
-- TaiSync RLS Policies
-- Migration 002: Row Level Security
-- ============================================================

-- ============================================================
-- Enable RLS on all tables
-- ============================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packing_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetup_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.travel_information ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Helper function: Check if user is a trip member
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_trip_member(p_trip_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.trip_members
    WHERE trip_id = p_trip_id
    AND user_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- Helper: Check if user is trip owner
CREATE OR REPLACE FUNCTION public.is_trip_owner(p_trip_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.trip_members
    WHERE trip_id = p_trip_id
    AND user_id = auth.uid()
    AND role = 'owner'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- Helper: Get the single trip id
CREATE OR REPLACE FUNCTION public.get_trip_id()
RETURNS UUID AS $$
BEGIN
  RETURN (SELECT id FROM public.trip LIMIT 1);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- ============================================================
-- PROFILES policies
-- ============================================================
-- Users can read profiles of trip members
CREATE POLICY "Trip members can view profiles" ON public.profiles
  FOR SELECT USING (
    auth.uid() = id
    OR EXISTS (
      SELECT 1 FROM public.trip_members tm1
      JOIN public.trip_members tm2 ON tm1.trip_id = tm2.trip_id
      WHERE tm1.user_id = auth.uid()
      AND tm2.user_id = profiles.id
    )
  );

-- Users can update their own profile
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

-- ============================================================
-- TRIP policies
-- ============================================================
CREATE POLICY "Trip members can view trip" ON public.trip
  FOR SELECT USING (public.is_trip_member(id));

CREATE POLICY "Only owners can update trip" ON public.trip
  FOR UPDATE USING (public.is_trip_owner(id));

-- ============================================================
-- TRIP MEMBERS policies
-- ============================================================
CREATE POLICY "Trip members can view member list" ON public.trip_members
  FOR SELECT USING (public.is_trip_member(trip_id));

CREATE POLICY "Owners can insert members" ON public.trip_members
  FOR INSERT WITH CHECK (public.is_trip_owner(trip_id) OR (
    -- Allow owner to be inserted initially (bootstrap)
    NOT EXISTS (SELECT 1 FROM public.trip_members WHERE trip_id = trip_members.trip_id)
  ));

CREATE POLICY "Owners can delete members" ON public.trip_members
  FOR DELETE USING (public.is_trip_owner(trip_id) AND user_id != auth.uid());

-- ============================================================
-- PLACES policies
-- ============================================================
CREATE POLICY "Trip members can view places" ON public.places
  FOR SELECT USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can insert places" ON public.places
  FOR INSERT WITH CHECK (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can update places" ON public.places
  FOR UPDATE USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can delete places" ON public.places
  FOR DELETE USING (public.is_trip_member(trip_id));

-- ============================================================
-- ITINERARY DAYS policies
-- ============================================================
CREATE POLICY "Trip members can view itinerary days" ON public.itinerary_days
  FOR SELECT USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can update itinerary days" ON public.itinerary_days
  FOR UPDATE USING (public.is_trip_member(trip_id));

-- ============================================================
-- ITINERARY ACTIVITIES policies
-- ============================================================
CREATE POLICY "Trip members can view activities" ON public.itinerary_activities
  FOR SELECT USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can insert activities" ON public.itinerary_activities
  FOR INSERT WITH CHECK (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can update activities" ON public.itinerary_activities
  FOR UPDATE USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can delete activities" ON public.itinerary_activities
  FOR DELETE USING (public.is_trip_member(trip_id));

-- ============================================================
-- NOTES policies
-- ============================================================
CREATE POLICY "Trip members can view notes" ON public.notes
  FOR SELECT USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can insert notes" ON public.notes
  FOR INSERT WITH CHECK (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can update notes" ON public.notes
  FOR UPDATE USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can delete notes" ON public.notes
  FOR DELETE USING (public.is_trip_member(trip_id));

-- ============================================================
-- EXPENSES policies
-- ============================================================
CREATE POLICY "Trip members can view expenses" ON public.expenses
  FOR SELECT USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can insert expenses" ON public.expenses
  FOR INSERT WITH CHECK (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can update expenses" ON public.expenses
  FOR UPDATE USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can delete expenses" ON public.expenses
  FOR DELETE USING (public.is_trip_member(trip_id));

-- ============================================================
-- EXPENSE PARTICIPANTS policies
-- ============================================================
CREATE POLICY "Trip members can view expense participants" ON public.expense_participants
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.expenses e
      JOIN public.trip_members tm ON tm.trip_id = e.trip_id
      WHERE e.id = expense_participants.expense_id
      AND tm.user_id = auth.uid()
    )
  );

CREATE POLICY "Trip members can manage expense participants" ON public.expense_participants
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.expenses e
      JOIN public.trip_members tm ON tm.trip_id = e.trip_id
      WHERE e.id = expense_participants.expense_id
      AND tm.user_id = auth.uid()
    )
  );

-- ============================================================
-- PACKING ITEMS policies
-- ============================================================
CREATE POLICY "Trip members can view packing items" ON public.packing_items
  FOR SELECT USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can insert packing items" ON public.packing_items
  FOR INSERT WITH CHECK (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can update packing items" ON public.packing_items
  FOR UPDATE USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can delete packing items" ON public.packing_items
  FOR DELETE USING (public.is_trip_member(trip_id));

-- ============================================================
-- MEETUP POINTS policies
-- ============================================================
CREATE POLICY "Trip members can view meetup points" ON public.meetup_points
  FOR SELECT USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can insert meetup points" ON public.meetup_points
  FOR INSERT WITH CHECK (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can update meetup points" ON public.meetup_points
  FOR UPDATE USING (public.is_trip_member(trip_id));

CREATE POLICY "Trip members can delete meetup points" ON public.meetup_points
  FOR DELETE USING (public.is_trip_member(trip_id));

-- ============================================================
-- MEMBER LOCATIONS policies
-- ============================================================
CREATE POLICY "Trip members can view locations" ON public.member_locations
  FOR SELECT USING (public.is_trip_member(trip_id));

-- Users can only insert/update their own location
CREATE POLICY "Users manage own location" ON public.member_locations
  FOR ALL USING (
    user_id = auth.uid()
    AND public.is_trip_member(trip_id)
  );

-- ============================================================
-- NOTIFICATIONS policies
-- ============================================================
CREATE POLICY "Users can view own notifications" ON public.notifications
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "System can insert notifications" ON public.notifications
  FOR INSERT WITH CHECK (public.is_trip_member(trip_id));

CREATE POLICY "Users can update own notifications" ON public.notifications
  FOR UPDATE USING (user_id = auth.uid());

-- ============================================================
-- TRAVEL INFORMATION policies
-- ============================================================
CREATE POLICY "Trip members can view travel info" ON public.travel_information
  FOR SELECT USING (public.is_trip_member(trip_id));

CREATE POLICY "Owners can manage travel info" ON public.travel_information
  FOR ALL USING (public.is_trip_owner(trip_id));

-- Also allow members to view
CREATE POLICY "Members can view travel info" ON public.travel_information
  FOR SELECT USING (public.is_trip_member(trip_id));
