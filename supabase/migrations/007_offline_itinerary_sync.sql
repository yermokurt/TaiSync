-- Offline itinerary batches use client-generated UUIDs. This RPC makes a
-- destructive day replacement atomic on the server after it was applied safely
-- to the device-local itinerary snapshot.
CREATE OR REPLACE FUNCTION public.replace_itinerary_day(
  p_day_id UUID,
  p_trip_id UUID,
  p_activities JSONB
)
RETURNS VOID AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_trip_member(p_trip_id) THEN
    RAISE EXCEPTION 'Only trip members can replace an itinerary day';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.itinerary_days
    WHERE id = p_day_id AND trip_id = p_trip_id
  ) THEN
    RAISE EXCEPTION 'Itinerary day does not belong to this trip';
  END IF;

  DELETE FROM public.itinerary_activities WHERE day_id = p_day_id AND trip_id = p_trip_id;

  INSERT INTO public.itinerary_activities (
    id, trip_id, day_id, place_id, title, description, start_time,
    duration_minutes, sort_order, added_by
  )
  SELECT
    (item->>'id')::UUID,
    p_trip_id,
    p_day_id,
    NULLIF(item->>'place_id', '')::UUID,
    item->>'title',
    NULLIF(item->>'description', ''),
    NULLIF(item->>'start_time', '')::TIME,
    NULLIF(item->>'duration_minutes', '')::INTEGER,
    COALESCE(NULLIF(item->>'sort_order', '')::INTEGER, ordinal - 1),
    auth.uid()
  FROM jsonb_array_elements(p_activities) WITH ORDINALITY AS entries(item, ordinal);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.replace_itinerary_day(UUID, UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.replace_itinerary_day(UUID, UUID, JSONB) TO authenticated;
