-- ============================================================
-- TaiSync Database Schema
-- Migration 001: Initial Schema
-- ============================================================

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- PROFILES
-- Extends Supabase auth.users
-- ============================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  last_active_at TIMESTAMPTZ DEFAULT NOW(),
  is_online BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TRIP (Single shared trip — only one row ever exists)
-- ============================================================
CREATE TABLE public.trip (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL DEFAULT 'Taiwan 2026',
  destination TEXT NOT NULL DEFAULT 'Taiwan',
  start_date DATE NOT NULL DEFAULT '2026-11-21',
  end_date DATE NOT NULL DEFAULT '2026-11-26',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert the single trip record
INSERT INTO public.trip (name, destination, start_date, end_date)
VALUES ('Taiwan 2026', 'Taiwan', '2026-11-21', '2026-11-26');

-- ============================================================
-- TRIP MEMBERS
-- Maximum 6 members enforced via constraint + trigger
-- ============================================================
CREATE TYPE public.member_role AS ENUM ('owner', 'member');

CREATE TABLE public.trip_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.member_role NOT NULL DEFAULT 'member',
  invited_by UUID REFERENCES public.profiles(id),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(trip_id, user_id)
);

-- Enforce max 6 members via trigger
CREATE OR REPLACE FUNCTION public.check_member_limit()
RETURNS TRIGGER AS $$
BEGIN
  IF (SELECT COUNT(*) FROM public.trip_members WHERE trip_id = NEW.trip_id) >= 6 THEN
    RAISE EXCEPTION 'Maximum 6 members allowed per trip';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER enforce_member_limit
  BEFORE INSERT ON public.trip_members
  FOR EACH ROW EXECUTE FUNCTION public.check_member_limit();

-- ============================================================
-- PLACES
-- ============================================================
CREATE TYPE public.place_category AS ENUM (
  'food', 'attraction', 'shopping', 'night_market',
  'cafe', 'hotel', 'convenience_store', 'other'
);

CREATE TYPE public.place_priority AS ENUM ('low', 'medium', 'high', 'must_visit');

CREATE TABLE public.places (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT,
  latitude DECIMAL(10, 8),
  longitude DECIMAL(11, 8),
  category public.place_category NOT NULL DEFAULT 'other',
  priority public.place_priority NOT NULL DEFAULT 'medium',
  notes TEXT,
  assigned_day INTEGER, -- 1-6
  google_maps_url TEXT,
  google_place_id TEXT,
  imported BOOLEAN DEFAULT FALSE,
  added_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_places_trip_id ON public.places(trip_id);
CREATE INDEX idx_places_category ON public.places(category);
CREATE INDEX idx_places_assigned_day ON public.places(assigned_day);

-- ============================================================
-- ITINERARY DAYS
-- ============================================================
CREATE TABLE public.itinerary_days (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL CHECK (day_number BETWEEN 1 AND 6),
  date DATE NOT NULL,
  title TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(trip_id, day_number)
);

-- Pre-populate 6 days
INSERT INTO public.itinerary_days (trip_id, day_number, date, title)
SELECT 
  t.id,
  d.day_number,
  (DATE '2026-11-21' + (d.day_number - 1) * INTERVAL '1 day')::DATE,
  'Day ' || d.day_number
FROM public.trip t
CROSS JOIN (
  SELECT generate_series(1, 6) AS day_number
) d;

-- ============================================================
-- ITINERARY ACTIVITIES
-- ============================================================
CREATE TABLE public.itinerary_activities (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  day_id UUID NOT NULL REFERENCES public.itinerary_days(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  place_id UUID REFERENCES public.places(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  start_time TIME,
  duration_minutes INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  added_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_activities_day_id ON public.itinerary_activities(day_id);
CREATE INDEX idx_activities_sort_order ON public.itinerary_activities(sort_order);

-- ============================================================
-- NOTES
-- ============================================================
CREATE TYPE public.note_type AS ENUM ('general', 'day', 'place');

CREATE TABLE public.notes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  type public.note_type NOT NULL DEFAULT 'general',
  title TEXT NOT NULL,
  content TEXT,
  day_number INTEGER,
  place_id UUID REFERENCES public.places(id) ON DELETE CASCADE,
  pinned BOOLEAN DEFAULT FALSE,
  added_by UUID REFERENCES public.profiles(id),
  last_edited_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notes_trip_id ON public.notes(trip_id);
CREATE INDEX idx_notes_type ON public.notes(type);

-- ============================================================
-- EXPENSES
-- ============================================================
CREATE TYPE public.expense_category AS ENUM (
  'food', 'transportation', 'hotel', 'shopping',
  'tickets', 'miscellaneous'
);

CREATE TYPE public.split_type AS ENUM ('equal', 'custom');

CREATE TABLE public.expenses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  amount_ntd DECIMAL(12, 2) NOT NULL,
  amount_php DECIMAL(12, 2),
  exchange_rate DECIMAL(10, 4),
  category public.expense_category NOT NULL DEFAULT 'miscellaneous',
  split_type public.split_type NOT NULL DEFAULT 'equal',
  paid_by UUID NOT NULL REFERENCES public.profiles(id),
  notes TEXT,
  expense_date DATE DEFAULT CURRENT_DATE,
  added_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_expenses_trip_id ON public.expenses(trip_id);
CREATE INDEX idx_expenses_paid_by ON public.expenses(paid_by);
CREATE INDEX idx_expenses_date ON public.expenses(expense_date);

-- ============================================================
-- EXPENSE PARTICIPANTS
-- ============================================================
CREATE TABLE public.expense_participants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  expense_id UUID NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  amount_ntd DECIMAL(12, 2) NOT NULL,
  amount_php DECIMAL(12, 2),
  paid BOOLEAN DEFAULT FALSE,
  UNIQUE(expense_id, user_id)
);

CREATE INDEX idx_expense_participants_expense_id ON public.expense_participants(expense_id);
CREATE INDEX idx_expense_participants_user_id ON public.expense_participants(user_id);

-- ============================================================
-- PACKING CHECKLIST
-- ============================================================
CREATE TYPE public.packing_category AS ENUM (
  'documents', 'electronics', 'clothing',
  'medication', 'toiletries', 'miscellaneous'
);

CREATE TABLE public.packing_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category public.packing_category NOT NULL DEFAULT 'miscellaneous',
  completed BOOLEAN DEFAULT FALSE,
  completed_by UUID REFERENCES public.profiles(id),
  completed_at TIMESTAMPTZ,
  added_by UUID REFERENCES public.profiles(id),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_packing_items_trip_id ON public.packing_items(trip_id);
CREATE INDEX idx_packing_items_category ON public.packing_items(category);

-- Pre-populate suggested items
-- (Will be inserted via the app or manually after setup)

-- ============================================================
-- MEETUP POINTS
-- ============================================================
CREATE TABLE public.meetup_points (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  address TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

CREATE INDEX idx_meetup_points_trip_id ON public.meetup_points(trip_id);

-- ============================================================
-- MEMBER LOCATIONS (Realtime GPS sharing)
-- ============================================================
CREATE TABLE public.member_locations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  accuracy DECIMAL(8, 2),
  is_sharing BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(trip_id, user_id)
);

CREATE INDEX idx_member_locations_trip_id ON public.member_locations(trip_id);

-- ============================================================
-- NOTIFICATIONS
-- ============================================================
CREATE TYPE public.notification_type AS ENUM (
  'expense_added', 'expense_edited', 'place_added',
  'itinerary_changed', 'notes_updated', 'member_joined',
  'member_removed', 'packing_updated', 'meetup_created',
  'general'
);

CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type public.notification_type NOT NULL,
  title TEXT NOT NULL,
  message TEXT,
  read BOOLEAN DEFAULT FALSE,
  related_id UUID,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX idx_notifications_trip_id ON public.notifications(trip_id);
CREATE INDEX idx_notifications_read ON public.notifications(read);

-- ============================================================
-- TRAVEL INFORMATION
-- ============================================================
CREATE TABLE public.travel_information (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  section TEXT NOT NULL, -- 'flight', 'hotel', 'emergency', 'transport'
  data JSONB NOT NULL DEFAULT '{}',
  updated_by UUID REFERENCES public.profiles(id),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(trip_id, section)
);

-- Pre-populate travel info sections
INSERT INTO public.travel_information (trip_id, section, data)
SELECT 
  t.id,
  s.section,
  s.default_data::JSONB
FROM public.trip t
CROSS JOIN (
  VALUES 
    ('flights', '{"outbound":{"airline":"","flightNumber":"","departureAirport":"","arrivalAirport":"","departureTime":"","arrivalTime":"","terminal":""},"return":{"airline":"","flightNumber":"","departureAirport":"","arrivalAirport":"","departureTime":"","arrivalTime":"","terminal":""}}'),
    ('hotels', '{"hotels":[]}'),
    ('emergency', '{"taiwan":{"police":"110","fire":"119","ambulance":"119","tourist_hotline":"0800-011-765"},"embassy":{"name":"","address":"","phone":"","hours":""},"personalContacts":[]}'),
    ('transport', '{"easyCard":{"notes":"","tips":""},"airportTransfer":{"notes":"","options":[]},"mrt":{"notes":"","usefulLines":[]}}')
) AS s(section, default_data);

-- ============================================================
-- FUNCTIONS
-- ============================================================

-- Auto-update updated_at timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to all tables with updated_at
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_places_updated_at BEFORE UPDATE ON public.places FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_activities_updated_at BEFORE UPDATE ON public.itinerary_activities FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_notes_updated_at BEFORE UPDATE ON public.notes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_expenses_updated_at BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_packing_updated_at BEFORE UPDATE ON public.packing_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Notify on expense insert
CREATE OR REPLACE FUNCTION public.notify_expense_added()
RETURNS TRIGGER AS $$
DECLARE
  v_trip_id UUID;
  v_payer_name TEXT;
  v_member RECORD;
BEGIN
  v_trip_id := NEW.trip_id;
  SELECT full_name INTO v_payer_name FROM public.profiles WHERE id = NEW.paid_by;
  
  FOR v_member IN 
    SELECT user_id FROM public.trip_members WHERE trip_id = v_trip_id AND user_id != NEW.added_by
  LOOP
    INSERT INTO public.notifications (trip_id, user_id, type, title, message, related_id, created_by)
    VALUES (
      v_trip_id,
      v_member.user_id,
      'expense_added',
      'New Expense Added',
      v_payer_name || ' added "' || NEW.title || '" (' || NEW.amount_ntd || ' NTD)',
      NEW.id,
      NEW.added_by
    );
  END LOOP;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_expense_added
  AFTER INSERT ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.notify_expense_added();
