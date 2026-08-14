'use client'

import { create } from 'zustand'
import { createClient } from '@/lib/supabase/client'
import type { Place, PlaceFormData } from '@/lib/types'
import { canAttemptNetwork } from '@/lib/offline/connectivity'
import { readSnapshot, rememberTripContext, writeSnapshot } from '@/lib/offline/repository'
import { queueMutation } from '@/lib/offline/sync-queue'
import { processPendingMutations } from '@/lib/offline/sync'

const makeId = () => crypto.randomUUID()
const now = () => new Date().toISOString()
interface PlacesState { places: Place[]; isLoading: boolean; error: string | null; fetchPlaces: (tripId: string, userId?: string) => Promise<void>; addPlace: (tripId: string, userId: string, data: PlaceFormData) => Promise<Place | null>; updatePlace: (id: string, data: Partial<PlaceFormData>, userId?: string) => Promise<void>; deletePlace: (id: string, userId?: string) => Promise<void>; subscribeToChanges: (tripId: string, userId?: string) => () => void }

export const usePlacesStore = create<PlacesState>((set, get) => {
  const persist = async (userId: string | undefined, tripId: string, places: Place[]) => { if (userId) { await writeSnapshot(userId, tripId, 'places', places); await rememberTripContext(userId, tripId) } }
  const queue = async (userId: string, tripId: string, entityId: string, operation: 'create' | 'update' | 'delete', payload: Record<string, unknown>) => { await queueMutation({ userId, tripId, entityType: 'place', entityId, operation, payload }); if (canAttemptNetwork()) void processPendingMutations(userId) }
  return {
    places: [], isLoading: false, error: null,
    fetchPlaces: async (tripId, userId) => {
      set({ isLoading: true, error: null }); if (userId) { const cached = await readSnapshot<Place[]>(userId, tripId, 'places'); if (cached) set({ places: cached, isLoading: false }) }
      if (!canAttemptNetwork()) { set({ isLoading: false }); return }
      const { data, error } = await createClient().from('places').select('*, added_by_profile:profiles!places_added_by_fkey(*)').eq('trip_id', tripId).order('created_at', { ascending: false })
      if (error) { set({ error: error.message, isLoading: false }); return }
      const places = (data ?? []) as Place[]; await persist(userId, tripId, places); set({ places, isLoading: false })
    },
    addPlace: async (tripId, userId, data) => {
      const place: Place = { id: makeId(), trip_id: tripId, name: data.name, address: data.address ?? null, latitude: data.latitude ?? null, longitude: data.longitude ?? null, category: data.category, priority: data.priority, notes: data.notes ?? null, assigned_day: data.assigned_day ?? null, google_maps_url: data.google_maps_url ?? null, google_place_id: null, imported: false, added_by: userId, created_at: now(), updated_at: now() }
      const places = [place, ...get().places]; try { await persist(userId, tripId, places) } catch { set({ error: 'This place could not be saved on this device.' }); return null }; set({ places }); await queue(userId, tripId, place.id, 'create', place as unknown as Record<string, unknown>); return place
    },
    updatePlace: async (id, data, userId) => {
      const current = get().places.find((place) => place.id === id); if (!current) return
      const updated = { ...current, ...data, updated_at: now() }; const places = get().places.map((place) => place.id === id ? updated : place)
      try { await persist(userId, current.trip_id, places) } catch { set({ error: 'This change could not be saved on this device.' }); return }; set({ places }); if (userId) await queue(userId, current.trip_id, id, 'update', data)
    },
    deletePlace: async (id, userId) => {
      const current = get().places.find((place) => place.id === id); if (!current) return
      const places = get().places.filter((place) => place.id !== id); try { await persist(userId, current.trip_id, places) } catch { set({ error: 'This deletion could not be saved on this device.' }); return }; set({ places }); if (userId) await queue(userId, current.trip_id, id, 'delete', {})
    },
    subscribeToChanges: (tripId, userId) => { const supabase = createClient(); let timer: ReturnType<typeof setTimeout> | null = null; const channel = supabase.channel(`places-realtime-${tripId}-${Math.random().toString(36).slice(2)}`).on('postgres_changes', { event: '*', schema: 'public', table: 'places', filter: `trip_id=eq.${tripId}` }, () => { if (timer) clearTimeout(timer); timer = setTimeout(() => void get().fetchPlaces(tripId, userId), 350) }).subscribe(); return () => { if (timer) clearTimeout(timer); supabase.removeChannel(channel) } },
  }
})
