import { createClient } from '@/lib/supabase/client'

/**
 * Fetch the latest cached exchange rate from Supabase.
 * Fallback to 1.72 (TWD/NTD to PHP) or 0.58 (PHP to TWD/NTD) if missing.
 */
export async function getExchangeRate(from: string, to: string): Promise<number> {
  const cleanFrom = from.toUpperCase()
  const cleanTo = to.toUpperCase()

  if (cleanFrom === cleanTo) return 1

  const supabase = createClient()
  try {
    const { data, error } = await supabase
      .from('exchange_rates')
      .select('rate')
      .eq('base_currency', cleanFrom)
      .eq('target_currency', cleanTo)
      .order('fetched_at', { ascending: false })
      .limit(1)
      .single()

    if (error || !data) {
      // Free-tier fallbacks
      if ((cleanFrom === 'NTD' || cleanFrom === 'TWD') && cleanTo === 'PHP') return 1.72
      if (cleanFrom === 'PHP' && (cleanTo === 'NTD' || cleanTo === 'TWD')) return 0.58
      return 1
    }

    return Number(data.rate)
  } catch {
    // Network/Offline fallbacks
    if ((cleanFrom === 'NTD' || cleanFrom === 'TWD') && cleanTo === 'PHP') return 1.72
    if (cleanFrom === 'PHP' && (cleanTo === 'NTD' || cleanTo === 'TWD')) return 0.58
    return 1
  }
}

/**
 * Direct currency conversion utility.
 * NTD -> PHP: amount * rate
 * PHP -> NTD: amount / rate
 */
export function convertNtdToPhp(amountNtd: number, rateNtdToPhp: number): number {
  return amountNtd * rateNtdToPhp
}

export function convertPhpToNtd(amountPhp: number, rateNtdToPhp: number): number {
  return rateNtdToPhp > 0 ? amountPhp / rateNtdToPhp : 0
}
