'use client'

import { create } from 'zustand'
import { createClient } from '@/lib/supabase/client'
import type { MemberLocation, MeetupPoint } from '@/lib/types'

interface LocationState {
  memberLocations: MemberLocation[]
  meetupPoints: MeetupPoint[]
  isSharing: boolean
  watchId: number | null
  setSharing: (sharing: boolean) => void
  fetchLocations: (tripId: string) => Promise<void>
  updateMyLocation: (tripId: string, userId: string, lat: number, lng: number, accuracy?: number) => Promise<void>
  fetchMeetupPoints: (tripId: string) => Promise<void>
  addMeetupPoint: (tripId: string, userId: string, data: { title: string; description?: string; latitude: number; longitude: number; address?: string }) => Promise<void>
  deleteMeetupPoint: (id: string) => Promise<void>
  startLocationSharing: (tripId: string, userId: string) => void
  stopLocationSharing: () => Promise<void>
  subscribeToChanges: (tripId: string) => () => void
}

export const useLocationStore = create<LocationState>((set, get) => ({
  memberLocations: [],
  meetupPoints: [],
  isSharing: false,
  watchId: null,

  setSharing: (isSharing) => set({ isSharing }),

  fetchLocations: async (tripId) => {
    const supabase = createClient()
    const { data } = await supabase
      .from('member_locations')
      .select('*, profile:profiles!user_id(*)')
      .eq('trip_id', tripId)
      .eq('is_sharing', true)

    set({ memberLocations: data ?? [] })
  },

  updateMyLocation: async (tripId, userId, lat, lng, accuracy) => {
    const supabase = createClient()
    await supabase.from('member_locations').upsert({
      trip_id: tripId,
      user_id: userId,
      latitude: lat,
      longitude: lng,
      accuracy: accuracy ?? null,
      is_sharing: true,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'trip_id,user_id' })
  },

  fetchMeetupPoints: async (tripId) => {
    const supabase = createClient()
    const { data } = await supabase
      .from('meetup_points')
      .select('*, created_by_profile:profiles!meetup_points_created_by_fkey(*)')
      .eq('trip_id', tripId)
      .eq('is_active', true)
      .order('created_at', { ascending: false })

    set({ meetupPoints: data ?? [] })
  },

  addMeetupPoint: async (tripId, userId, data) => {
    const supabase = createClient()
    const { data: point } = await supabase
      .from('meetup_points')
      .insert({ ...data, trip_id: tripId, created_by: userId })
      .select('*, created_by_profile:profiles!meetup_points_created_by_fkey(*)')
      .single()

    if (point) {
      set((state) => ({ meetupPoints: [point, ...state.meetupPoints] }))
    }
  },

  deleteMeetupPoint: async (id) => {
    const supabase = createClient()
    await supabase.from('meetup_points').update({ is_active: false }).eq('id', id)
    set((state) => ({
      meetupPoints: state.meetupPoints.filter((p) => p.id !== id),
    }))
  },

  startLocationSharing: (tripId, userId) => {
    if (!navigator.geolocation) return

    set({ isSharing: true })

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        get().updateMyLocation(
          tripId,
          userId,
          position.coords.latitude,
          position.coords.longitude,
          position.coords.accuracy
        )
      },
      (error) => { console.error('Geolocation error:', error) },
      {
        enableHighAccuracy: false, // Battery optimization
        timeout: 30000,
        maximumAge: 30000, // Cache for 30s
      }
    )

    set({ watchId })
  },

  stopLocationSharing: async () => {
    const { watchId } = get()
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId)
    }
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data: member } = await supabase.from('trip_members').select('trip_id').eq('user_id', user.id).single()
      if (member) {
        await supabase
          .from('member_locations')
          .update({ is_sharing: false, updated_at: new Date().toISOString() })
          .eq('trip_id', member.trip_id)
          .eq('user_id', user.id)
      }
    }
    set({ isSharing: false, watchId: null })
  },

  subscribeToChanges: (tripId) => {
    const supabase = createClient()
    const channel = supabase
      .channel(`locations-realtime-${tripId}-${Math.random().toString(36).substring(7)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'member_locations', filter: `trip_id=eq.${tripId}` },
        () => { get().fetchLocations(tripId) }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meetup_points', filter: `trip_id=eq.${tripId}` },
        () => { get().fetchMeetupPoints(tripId) }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  },
}))
