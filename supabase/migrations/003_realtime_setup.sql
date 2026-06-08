-- ============================================================
-- TaiSync Realtime Setup
-- Migration 003: Enable Realtime
-- ============================================================

-- Enable realtime for collaborative tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.places;
ALTER PUBLICATION supabase_realtime ADD TABLE public.itinerary_days;
ALTER PUBLICATION supabase_realtime ADD TABLE public.itinerary_activities;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.expenses;
ALTER PUBLICATION supabase_realtime ADD TABLE public.expense_participants;
ALTER PUBLICATION supabase_realtime ADD TABLE public.packing_items;
ALTER PUBLICATION supabase_realtime ADD TABLE public.meetup_points;
ALTER PUBLICATION supabase_realtime ADD TABLE public.member_locations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.trip_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.travel_information;
