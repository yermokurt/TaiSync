-- ============================================================
-- TaiSync Currency & Exchange Rate Tables
-- Migration 004: Currency & Balances Schema
-- ============================================================

CREATE TABLE IF NOT EXISTS public.exchange_rates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  base_currency TEXT NOT NULL,
  target_currency TEXT NOT NULL,
  rate DECIMAL(12, 6) NOT NULL,
  fetched_at TIMESTAMPTZ DEFAULT NOW() DEFAULT NOW(),
  UNIQUE(base_currency, target_currency)
);

CREATE TABLE IF NOT EXISTS public.member_balances (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL REFERENCES public.trip(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance_ntd DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  UNIQUE(trip_id, member_id)
);

-- Enable Row Level Security
ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_balances ENABLE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS "Anyone can view exchange rates" ON public.exchange_rates;
CREATE POLICY "Anyone can view exchange rates" ON public.exchange_rates
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Service role can manage exchange rates" ON public.exchange_rates;
CREATE POLICY "Service role can manage exchange rates" ON public.exchange_rates
  FOR ALL USING (true);

DROP POLICY IF EXISTS "Trip members can view balances" ON public.member_balances;
CREATE POLICY "Trip members can view balances" ON public.member_balances
  FOR SELECT USING (public.is_trip_member(trip_id));

DROP POLICY IF EXISTS "Trip members can manage balances" ON public.member_balances;
CREATE POLICY "Trip members can manage balances" ON public.member_balances
  FOR ALL USING (public.is_trip_member(trip_id));
