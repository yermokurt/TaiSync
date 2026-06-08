import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/**
 * CRON Task: Updates the cached exchange rates in the Supabase database.
 * Enforces a strict maximum of one fetch every 24 hours.
 */
export async function GET(request: NextRequest) {
  // Check authorization header if configured (optional protection for cron routes)
  const authHeader = request.headers.get('authorization')
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized CRON request' }, { status: 401 })
  }

  const supabase = await createServiceClient()

  try {
    // 1. Fetch latest rate fetched_at to check 24h constraint
    const { data: latestRates, error: selectError } = await supabase
      .from('exchange_rates')
      .select('fetched_at')
      .order('fetched_at', { ascending: false })
      .limit(1)

    if (selectError && !selectError.message.includes('relation "exchange_rates" does not exist')) {
      throw new Error(`Supabase query failed: ${selectError.message}`)
    }

    if (latestRates && latestRates.length > 0) {
      const lastFetched = new Date(latestRates[0].fetched_at).getTime()
      const now = new Date().getTime()
      const hoursSinceLastFetch = (now - lastFetched) / (1000 * 60 * 60)

      // If fetched less than 24 hours ago, skip API call to preserve free tier limits
      if (hoursSinceLastFetch < 24) {
        return NextResponse.json({
          status: 'skipped',
          reason: 'Exchange rate updated less than 24 hours ago',
          hours_remaining: (24 - hoursSinceLastFetch).toFixed(2),
          last_updated: latestRates[0].fetched_at,
        })
      }
    }

    // 2. Fetch fresh exchange rates from the open rate API (no API key required)
    const apiRes = await fetch('https://open.er-api.com/v6/latest/TWD')
    if (!apiRes.ok) {
      throw new Error('Exchange rate API returned a bad status code')
    }

    const apiData = await apiRes.json()
    const ntdToPhp = apiData.rates?.PHP

    if (!ntdToPhp || typeof ntdToPhp !== 'number') {
      throw new Error('Invalid rate format retrieved from Exchange API')
    }

    const nowIso = new Date().toISOString()

    // 3. Upsert TWD & NTD currency rate records
    const records = [
      { base_currency: 'TWD', target_currency: 'PHP', rate: ntdToPhp, fetched_at: nowIso },
      { base_currency: 'PHP', target_currency: 'TWD', rate: 1 / ntdToPhp, fetched_at: nowIso },
      { base_currency: 'NTD', target_currency: 'PHP', rate: ntdToPhp, fetched_at: nowIso },
      { base_currency: 'PHP', target_currency: 'NTD', rate: 1 / ntdToPhp, fetched_at: nowIso }
    ]

    const { error: upsertError } = await supabase
      .from('exchange_rates')
      .upsert(records, { onConflict: 'base_currency,target_currency' })

    if (upsertError) {
      throw new Error(`Database upsert failed: ${upsertError.message}`)
    }

    return NextResponse.json({
      status: 'success',
      rate: ntdToPhp,
      updated_at: nowIso,
    })
  } catch (err: any) {
    return NextResponse.json({
      status: 'error',
      message: err.message || 'Failed to sync exchange rates',
    }, { status: 500 })
  }
}
