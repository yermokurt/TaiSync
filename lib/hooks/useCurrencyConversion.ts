'use client'

import { useExchangeStore } from '@/lib/stores/useExchangeStore'

export function useCurrencyConversion() {
  const currency = useExchangeStore((state) => state.currencyPreference)
  const rate = useExchangeStore((state) => state.rate)

  const convert = (amountNtd: number) => {
    if (currency === 'PHP') {
      return amountNtd * rate
    }
    return amountNtd
  }

  return { convert, rate, currency }
}
