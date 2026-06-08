'use client'

import { create } from 'zustand'
import { createClient } from '@/lib/supabase/client'
import type { ItineraryDay, ItineraryActivity, ActivityFormData } from '@/lib/types'

interface ItineraryState {
  days: ItineraryDay[]
  isLoading: boolean
  error: string | null
  fetchItinerary: (tripId: string) => Promise<void>
  addActivity: (tripId: string, userId: string, data: ActivityFormData) => Promise<void>
  updateActivity: (id: string, data: Partial<ActivityFormData>) => Promise<void>
  deleteActivity: (id: string) => Promise<void>
  reorderActivities: (dayId: string, activities: ItineraryActivity[]) => Promise<void>
  moveActivity: (activityId: string, newDayId: string, sortOrder: number) => Promise<void>
  subscribeToChanges: (tripId: string) => () => void
}

export const useItineraryStore = create<ItineraryState>((set, get) => ({
  days: [],
  isLoading: false,
  error: null,

  fetchItinerary: async (tripId) => {
    set({ isLoading: true })
    const supabase = createClient()

    const { data: days, error } = await supabase
      .from('itinerary_days')
      .select(`
        *,
        activities:itinerary_activities(
          *,
          place:places(*),
          added_by_profile:profiles!itinerary_activities_added_by_fkey(*)
        )
      `)
      .eq('trip_id', tripId)
      .order('day_number')

    if (error) {
      set({ error: error.message, isLoading: false })
      return
    }

    // Sort activities by sort_order within each day
    const daysWithSorted = (days ?? []).map((d) => ({
      ...d,
      activities: [...(d.activities ?? [])].sort((a: ItineraryActivity, b: ItineraryActivity) => a.sort_order - b.sort_order),
    }))

    set({ days: daysWithSorted, isLoading: false })
  },

  addActivity: async (tripId, userId, data) => {
    const supabase = createClient()

    // Get next sort order
    const day = get().days.find((d) => d.id === data.day_id)
    const sortOrder = (day?.activities?.length ?? 0)

    await supabase.from('itinerary_activities').insert({
      ...data,
      trip_id: tripId,
      added_by: userId,
      sort_order: sortOrder,
    })

    await get().fetchItinerary(tripId)
  },

  updateActivity: async (id, data) => {
    const supabase = createClient()
    await supabase.from('itinerary_activities').update(data).eq('id', id)

    const tripId = get().days[0]?.trip_id
    if (tripId) await get().fetchItinerary(tripId)
  },

  deleteActivity: async (id) => {
    const supabase = createClient()
    await supabase.from('itinerary_activities').delete().eq('id', id)

    set((state) => ({
      days: state.days.map((day) => ({
        ...day,
        activities: (day.activities ?? []).filter((a) => a.id !== id),
      })),
    }))
  },

  reorderActivities: async (dayId, activities) => {
    const supabase = createClient()

    // Update sort_order in DB
    const updates = activities.map((a, i) =>
      supabase
        .from('itinerary_activities')
        .update({ sort_order: i })
        .eq('id', a.id)
    )
    await Promise.all(updates)

    // Update local state immediately
    set((state) => ({
      days: state.days.map((day) =>
        day.id === dayId
          ? { ...day, activities: activities.map((a, i) => ({ ...a, sort_order: i })) }
          : day
      ),
    }))
  },

  moveActivity: async (activityId, newDayId, sortOrder) => {
    const supabase = createClient()
    await supabase
      .from('itinerary_activities')
      .update({ day_id: newDayId, sort_order: sortOrder })
      .eq('id', activityId)

    const tripId = get().days[0]?.trip_id
    if (tripId) await get().fetchItinerary(tripId)
  },

  subscribeToChanges: (tripId) => {
    const supabase = createClient()
    const channel = supabase
      .channel(`itinerary-realtime-${tripId}-${Math.random().toString(36).substring(7)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'itinerary_activities', filter: `trip_id=eq.${tripId}` },
        () => { get().fetchItinerary(tripId) }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'itinerary_days', filter: `trip_id=eq.${tripId}` },
        () => { get().fetchItinerary(tripId) }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  },
}))
