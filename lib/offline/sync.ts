'use client'

import { createClient } from '@/lib/supabase/client'
import type { ItineraryActivity } from '@/lib/types'
import { canAttemptNetwork, useConnectivityStore } from './connectivity'
import { listPendingMutations, recordMutationFailure, refreshQueueState, removeMutation } from './sync-queue'
import type { PendingMutation } from './db'

function itineraryRow(activity: ItineraryActivity) {
  return {
    id: activity.id, trip_id: activity.trip_id, day_id: activity.day_id,
    place_id: activity.place_id, title: activity.title, description: activity.description,
    start_time: activity.start_time, duration_minutes: activity.duration_minutes,
    sort_order: activity.sort_order, added_by: activity.added_by,
  }
}

async function syncMutation(item: PendingMutation) {
  const supabase = createClient()
  if (item.entityType === 'place') {
    if (item.operation === 'create') return supabase.from('places').upsert(item.payload, { onConflict: 'id' })
    if (item.operation === 'update') return supabase.from('places').update(item.payload).eq('id', item.entityId)
    return supabase.from('places').delete().eq('id', item.entityId)
  }
  if (item.entityType === 'itinerary_activity') {
    if (item.operation === 'create') return supabase.from('itinerary_activities').upsert(item.payload, { onConflict: 'id' })
    if (item.operation === 'update') return supabase.from('itinerary_activities').update(item.payload).eq('id', item.entityId)
    return supabase.from('itinerary_activities').delete().eq('id', item.entityId)
  }

  const payload = item.payload as { dayId: string; tripId: string; activities: ItineraryActivity[] }
  if (item.entityType === 'itinerary_replace') {
    return supabase.rpc('replace_itinerary_day', { p_day_id: payload.dayId, p_trip_id: payload.tripId, p_activities: payload.activities.map(itineraryRow) })
  }
  return supabase.from('itinerary_activities').upsert(payload.activities.map(itineraryRow), { onConflict: 'id' })
}

export async function processPendingMutations(userId: string, force = false) {
  if (!canAttemptNetwork()) return
  const state = useConnectivityStore.getState()
  state.setSyncing()
  const items = await listPendingMutations(userId)
  for (const item of items) {
    if (!force && item.nextAttemptAt && new Date(item.nextAttemptAt).getTime() > Date.now()) continue
    const { error } = await syncMutation(item)
    if (error) {
      await recordMutationFailure(item, error.message)
      useConnectivityStore.getState().setError('Some changes could not sync. They are safely kept on this device.')
      break
    }
    await removeMutation(item.id)
  }
  await refreshQueueState(userId)
}
