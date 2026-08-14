'use client'

import { create } from 'zustand'
import { createClient } from '@/lib/supabase/client'
import type { ItineraryDay, ItineraryActivity, ActivityFormData } from '@/lib/types'
import { canAttemptNetwork } from '@/lib/offline/connectivity'
import { hasImportedBatch, markImportedBatch, readSnapshot, rememberTripContext, writeSnapshot } from '@/lib/offline/repository'
import { queueMutation } from '@/lib/offline/sync-queue'
import { processPendingMutations } from '@/lib/offline/sync'

const makeId = () => crypto.randomUUID()
const now = () => new Date().toISOString()
const sortDays = (days: ItineraryDay[]) => days.map((day) => ({ ...day, activities: [...(day.activities ?? [])].sort((a, b) => a.sort_order - b.sort_order) }))

export type ImportedActivity = Pick<ItineraryActivity, 'id' | 'title' | 'description' | 'start_time' | 'duration_minutes' | 'place_id'>

interface ItineraryState {
  days: ItineraryDay[]
  isLoading: boolean
  error: string | null
  lastSyncedAt: string | null
  fetchItinerary: (tripId: string, userId?: string) => Promise<void>
  addActivity: (tripId: string, userId: string, data: ActivityFormData) => Promise<void>
  updateActivity: (id: string, data: Partial<ActivityFormData>, userId?: string) => Promise<void>
  deleteActivity: (id: string, userId?: string) => Promise<void>
  reorderActivities: (dayId: string, activities: ItineraryActivity[], userId?: string) => Promise<void>
  moveActivity: (activityId: string, newDayId: string, sortOrder: number, userId?: string) => Promise<void>
  importActivities: (tripId: string, userId: string, dayId: string, activities: ImportedActivity[], behavior: 'add' | 'replace', importBatchId: string) => Promise<boolean>
  subscribeToChanges: (tripId: string, userId?: string) => () => void
}

export const useItineraryStore = create<ItineraryState>((set, get) => {
  const persist = async (userId: string | undefined, tripId: string, days: ItineraryDay[]) => {
    if (userId) { await writeSnapshot(userId, tripId, 'itinerary', sortDays(days)); await rememberTripContext(userId, tripId) }
  }

  const queueAndSync = async (userId: string | undefined, mutation: Parameters<typeof queueMutation>[0]) => {
    if (!userId) return
    await queueMutation(mutation)
    if (canAttemptNetwork()) void processPendingMutations(userId)
  }

  return {
    days: [], isLoading: false, error: null, lastSyncedAt: null,

    fetchItinerary: async (tripId, userId) => {
      set({ isLoading: true, error: null })
      if (userId) {
        const cached = await readSnapshot<ItineraryDay[]>(userId, tripId, 'itinerary')
        if (cached) set({ days: sortDays(cached), isLoading: false })
      }
      if (!canAttemptNetwork()) { set({ isLoading: false }); return }
      const supabase = createClient()
      const { data: days, error } = await supabase.from('itinerary_days').select(`
        *, activities:itinerary_activities(*, place:places(*), added_by_profile:profiles!itinerary_activities_added_by_fkey(*))
      `).eq('trip_id', tripId).order('day_number')
      if (error) { set({ error: error.message, isLoading: false }); return }
      const sorted = sortDays((days ?? []) as ItineraryDay[])
      await persist(userId, tripId, sorted)
      set({ days: sorted, isLoading: false, lastSyncedAt: now() })
    },

    addActivity: async (tripId, userId, data) => {
      const day = get().days.find((item) => item.id === data.day_id)
      if (!day) return
      const activity: ItineraryActivity = { id: makeId(), trip_id: tripId, day_id: data.day_id, place_id: data.place_id ?? null, title: data.title, description: data.description ?? null, start_time: data.start_time ?? null, duration_minutes: data.duration_minutes ?? null, sort_order: day.activities?.length ?? 0, added_by: userId, created_at: now(), updated_at: now() }
      const days = get().days.map((item) => item.id === day.id ? { ...item, activities: [...(item.activities ?? []), activity] } : item)
      try { await persist(userId, tripId, days) } catch { set({ error: 'Your activity could not be saved on this device.' }); return }
      set({ days: sortDays(days) })
      await queueAndSync(userId, { userId, tripId, entityType: 'itinerary_activity', entityId: activity.id, operation: 'create', payload: activity as unknown as Record<string, unknown> })
    },

    updateActivity: async (id, data, userId) => {
      const current = get().days.flatMap((day) => day.activities ?? []).find((activity) => activity.id === id)
      if (!current) return
      const updated = { ...current, ...data, updated_at: now() } as ItineraryActivity
      const days = get().days.map((day) => ({ ...day, activities: day.activities?.map((activity) => activity.id === id ? updated : activity) }))
      try { await persist(userId, current.trip_id, days) } catch { set({ error: 'Your edit could not be saved on this device.' }); return }
      set({ days: sortDays(days) })
      await queueAndSync(userId, { userId: userId ?? current.added_by ?? 'unknown', tripId: current.trip_id, entityType: 'itinerary_activity', entityId: id, operation: 'update', payload: data })
    },

    deleteActivity: async (id, userId) => {
      const current = get().days.flatMap((day) => day.activities ?? []).find((activity) => activity.id === id)
      if (!current) return
      const days = get().days.map((day) => ({ ...day, activities: (day.activities ?? []).filter((activity) => activity.id !== id) }))
      try { await persist(userId, current.trip_id, days) } catch { set({ error: 'Your deletion could not be saved on this device.' }); return }
      set({ days })
      await queueAndSync(userId, { userId: userId ?? current.added_by ?? 'unknown', tripId: current.trip_id, entityType: 'itinerary_activity', entityId: id, operation: 'delete', payload: {} })
    },

    reorderActivities: async (dayId, activities, userId) => {
      const day = get().days.find((item) => item.id === dayId)
      if (!day) return
      const reordered = activities.map((activity, sort_order) => ({ ...activity, sort_order, updated_at: now() }))
      const days = get().days.map((item) => item.id === dayId ? { ...item, activities: reordered } : item)
      try { await persist(userId, day.trip_id, days) } catch { set({ error: 'The new order could not be saved on this device.' }); return }
      set({ days })
      await queueAndSync(userId, { userId: userId ?? reordered[0]?.added_by ?? 'unknown', tripId: day.trip_id, entityType: 'itinerary_batch', entityId: dayId, operation: 'batch', payload: { tripId: day.trip_id, dayId, activities: reordered } })
    },

    moveActivity: async (activityId, newDayId, sortOrder, userId) => {
      const sourceDay = get().days.find((day) => day.activities?.some((activity) => activity.id === activityId))
      const targetDay = get().days.find((day) => day.id === newDayId)
      if (!sourceDay || !targetDay) return
      const moved = sourceDay.activities?.find((activity) => activity.id === activityId)
      if (!moved) return
      const without = (sourceDay.activities ?? []).filter((activity) => activity.id !== activityId)
      const target = [...(targetDay.activities ?? [])]; target.splice(sortOrder, 0, { ...moved, day_id: newDayId })
      const days = get().days.map((day) => day.id === sourceDay.id ? { ...day, activities: without } : day.id === targetDay.id ? { ...day, activities: target } : day)
      try { await persist(userId, sourceDay.trip_id, days) } catch { set({ error: 'The move could not be saved on this device.' }); return }
      set({ days: sortDays(days) })
      await queueAndSync(userId, { userId: userId ?? moved.added_by ?? 'unknown', tripId: sourceDay.trip_id, entityType: 'itinerary_activity', entityId: activityId, operation: 'update', payload: { day_id: newDayId, sort_order: sortOrder } })
    },

    importActivities: async (tripId, userId, dayId, activities, behavior, importBatchId) => {
      const day = get().days.find((item) => item.id === dayId)
      if (!day || activities.length === 0) return false
      if (await hasImportedBatch(userId, tripId, importBatchId)) {
        set({ error: 'This itinerary file was already imported on this device.' })
        return false
      }
      const existing = behavior === 'replace' ? [] : day.activities ?? []
      const imported: ItineraryActivity[] = activities.map((activity, index) => ({ ...activity, trip_id: tripId, day_id: dayId, place_id: activity.place_id ?? null, description: activity.description ?? null, start_time: activity.start_time ?? null, duration_minutes: activity.duration_minutes ?? null, sort_order: existing.length + index, added_by: userId, created_at: now(), updated_at: now() }))
      const days = get().days.map((item) => item.id === dayId ? { ...item, activities: [...existing, ...imported] } : item)
      const previousDays = get().days
      try {
        // Persist the complete snapshot and its one queue item before making it visible.
        // If either IndexedDB write fails, restore the prior snapshot and leave UI untouched.
        await persist(userId, tripId, days)
        await queueAndSync(userId, { userId, tripId, entityType: behavior === 'replace' ? 'itinerary_replace' : 'itinerary_batch', entityId: importBatchId, operation: behavior === 'replace' ? 'replace' : 'batch', payload: { tripId, dayId, activities: imported, importBatchId } })
        await markImportedBatch(userId, tripId, importBatchId)
      } catch {
        try { await persist(userId, tripId, previousDays) } catch {}
        set({ error: 'The import could not be saved on this device. Nothing was changed.' })
        return false
      }
      set({ days: sortDays(days), lastSyncedAt: null })
      return true
    },

    subscribeToChanges: (tripId, userId) => {
      const supabase = createClient(); let refreshTimer: ReturnType<typeof setTimeout> | null = null
      const refresh = () => { if (refreshTimer) clearTimeout(refreshTimer); refreshTimer = setTimeout(() => { void get().fetchItinerary(tripId, userId) }, 350) }
      const channel = supabase.channel(`itinerary-realtime-${tripId}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'itinerary_activities', filter: `trip_id=eq.${tripId}` }, refresh)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'itinerary_days', filter: `trip_id=eq.${tripId}` }, refresh).subscribe()
      return () => { if (refreshTimer) clearTimeout(refreshTimer); supabase.removeChannel(channel) }
    },
  }
})
