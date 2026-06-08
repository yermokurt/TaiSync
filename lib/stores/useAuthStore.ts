'use client'

import { create } from 'zustand'
import { createClient } from '@/lib/supabase/client'
import type { Profile, TripMember } from '@/lib/types'

interface AuthState {
  user: Profile | null
  tripMember: TripMember | null
  tripId: string | null
  isLoading: boolean
  setUser: (user: Profile | null) => void
  setTripMember: (member: TripMember | null) => void
  initialize: () => Promise<void>
  signOut: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  tripMember: null,
  tripId: null,
  isLoading: true,

  setUser: (user) => set({ user }),
  setTripMember: (tripMember) =>
    set({ tripMember, tripId: tripMember?.trip_id ?? null }),

  initialize: async () => {
    const supabase = createClient()
    set({ isLoading: true })

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      set({ user: null, tripMember: null, tripId: null, isLoading: false })
      return
    }

    const [profileResult, memberResult] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase
        .from('trip_members')
        .select('*, profile:profiles!user_id(*)')
        .eq('user_id', user.id)
        .single(),
    ])

    set({
      user: profileResult.data,
      tripMember: memberResult.data,
      tripId: memberResult.data?.trip_id ?? null,
      isLoading: false,
    })
  },

  signOut: async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    set({ user: null, tripMember: null, tripId: null })
  },
}))
