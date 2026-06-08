'use client'

import { useExchangeStore } from '@/lib/stores/useExchangeStore'

export function useCurrencyPreference() {
  const currency = useExchangeStore((state) => state.currencyPreference)
  const setCurrency = useExchangeStore((state) => state.setCurrencyPreference)

  return { currency, setCurrency }
}
