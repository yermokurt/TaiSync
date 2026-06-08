import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

// Fallback exchange rates if API is unavailable
const FALLBACK_RATES = {
  NTD_TO_PHP: 1.72, // Approximate: 1 NTD ≈ 1.72 PHP
  PHP_TO_NTD: 0.58, // Approximate: 1 PHP ≈ 0.58 NTD
  LAST_UPDATED: new Date().toISOString(),
}

export async function GET(_request: NextRequest) {
  try {
    // Try Open Exchange Rates (free tier)
    const response = await fetch(
      'https://open.er-api.com/v6/latest/TWD',
      { next: { revalidate: 21600 } } // Cache 6 hours
    )

    if (!response.ok) {
      throw new Error('Exchange rate API unavailable')
    }

    const data = await response.json()

    const ntdToPhp = data.rates?.PHP ?? FALLBACK_RATES.NTD_TO_PHP
    const phpToNtd = ntdToPhp > 0 ? 1 / ntdToPhp : FALLBACK_RATES.PHP_TO_NTD

    return NextResponse.json({
      ntd_to_php: ntdToPhp,
      php_to_ntd: phpToNtd,
      last_updated: new Date().toISOString(),
      source: 'api',
    })
  } catch {
    // Return fallback rates
    return NextResponse.json({
      ntd_to_php: FALLBACK_RATES.NTD_TO_PHP,
      php_to_ntd: FALLBACK_RATES.PHP_TO_NTD,
      last_updated: FALLBACK_RATES.LAST_UPDATED,
      source: 'fallback',
    })
  }
}
