'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createClient } from '@/lib/supabase/client'

export interface ExchangeState {
  rate: number
  lastUpdated: string | null
  isOfflineMode: boolean
  isLoading: boolean
  currencyPreference: 'NTD' | 'PHP'
  fetchExchangeRate: () => Promise<void>
  setCurrencyPreference: (pref: 'NTD' | 'PHP') => void
}

export const useExchangeStore = create<ExchangeState>()(
  persist(
    (set) => ({
      rate: 1.72,
      lastUpdated: null,
      isOfflineMode: false,
      isLoading: false,
      currencyPreference: 'NTD',

      setCurrencyPreference: (pref) => set({ currencyPreference: pref }),

      fetchExchangeRate: async () => {
        set({ isLoading: true })
        const supabase = createClient()
        try {
          const { data, error } = await supabase
            .from('exchange_rates')
            .select('rate, fetched_at')
            .eq('base_currency', 'NTD')
            .eq('target_currency', 'PHP')
            .order('fetched_at', { ascending: false })
            .limit(1)
            .single()

          if (error || !data) {
            // Keep localStorage cached rate, flag offlineMode as active
            set({ isOfflineMode: true, isLoading: false })
            return
          }

          set({
            rate: Number(data.rate),
            lastUpdated: data.fetched_at,
            isOfflineMode: false,
            isLoading: false,
          })
        } catch {
          // Fetch failed (network disconnect/offline)
          set({ isOfflineMode: true, isLoading: false })
        }
      },
    }),
    {
      name: 'taisync-exchange-store',
    }
  )
)
