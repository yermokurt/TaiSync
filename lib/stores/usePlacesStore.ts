'use client'

import { create } from 'zustand'
import { createClient } from '@/lib/supabase/client'
import type { Place, PlaceFormData } from '@/lib/types'

interface PlacesState {
  places: Place[]
  isLoading: boolean
  error: string | null
  fetchPlaces: (tripId: string) => Promise<void>
  addPlace: (tripId: string, userId: string, data: PlaceFormData) => Promise<Place | null>
  updatePlace: (id: string, data: Partial<PlaceFormData>) => Promise<void>
  deletePlace: (id: string) => Promise<void>
  subscribeToChanges: (tripId: string) => () => void
}

export const usePlacesStore = create<PlacesState>((set, get) => ({
  places: [],
  isLoading: false,
  error: null,

  fetchPlaces: async (tripId) => {
    set({ isLoading: true, error: null })
    const supabase = createClient()

    const { data, error } = await supabase
      .from('places')
      .select('*, added_by_profile:profiles!places_added_by_fkey(*)')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: false })

    if (error) {
      set({ error: error.message, isLoading: false })
      return
    }

    set({ places: data ?? [], isLoading: false })
  },

  addPlace: async (tripId, userId, data) => {
    const supabase = createClient()
    const { data: place, error } = await supabase
      .from('places')
      .insert({ ...data, trip_id: tripId, added_by: userId })
      .select('*, added_by_profile:profiles!places_added_by_fkey(*)')
      .single()

    if (error || !place) return null

    set((state) => ({ places: [place, ...state.places] }))
    return place
  },

  updatePlace: async (id, data) => {
    const supabase = createClient()
    const { data: updated, error } = await supabase
      .from('places')
      .update(data)
      .eq('id', id)
      .select('*, added_by_profile:profiles!places_added_by_fkey(*)')
      .single()

    if (error || !updated) return

    set((state) => ({
      places: state.places.map((p) => (p.id === id ? updated : p)),
    }))
  },

  deletePlace: async (id) => {
    const supabase = createClient()
    await supabase.from('places').delete().eq('id', id)
    set((state) => ({ places: state.places.filter((p) => p.id !== id) }))
  },

  subscribeToChanges: (tripId) => {
    const supabase = createClient()
    const channel = supabase
      .channel(`places-realtime-${tripId}-${Math.random().toString(36).substring(7)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'places', filter: `trip_id=eq.${tripId}` },
        () => {
          get().fetchPlaces(tripId)
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  },
}))
