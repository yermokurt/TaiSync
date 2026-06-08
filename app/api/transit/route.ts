import { NextRequest, NextResponse } from 'next/server'

const TDX_BASE_URL = 'https://tdx.transportdata.tw/api/basic'
const TDX_AUTH_URL = 'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token'

let tokenCache: { token: string; expiresAt: number } | null = null

async function getTDXToken(): Promise<string | null> {
  const clientId = process.env.TDX_CLIENT_ID
  const clientSecret = process.env.TDX_CLIENT_SECRET

  if (!clientId || !clientSecret) {
    return null
  }

  // Return cached token if still valid
  if (tokenCache && Date.now() < tokenCache.expiresAt - 60000) {
    return tokenCache.token
  }

  try {
    const response = await fetch(TDX_AUTH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
      }),
    })

    if (!response.ok) return null

    const data = await response.json()
    tokenCache = {
      token: data.access_token,
      expiresAt: Date.now() + data.expires_in * 1000,
    }

    return tokenCache.token
  } catch {
    return null
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const type = searchParams.get('type') // 'mrt', 'tra', 'thsr', 'bus'
  const endpoint = searchParams.get('endpoint')

  const token = await getTDXToken()

  if (!token) {
    return NextResponse.json(
      {
        error: 'TDX API credentials not configured',
        message: 'Taiwan Transit features require TDX_CLIENT_ID and TDX_CLIENT_SECRET environment variables.',
        available: false,
      },
      { status: 503 }
    )
  }

  if (!endpoint) {
    return NextResponse.json({ error: 'Missing endpoint parameter' }, { status: 400 })
  }

  try {
    const response = await fetch(`${TDX_BASE_URL}${endpoint}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`TDX API error: ${response.status}`)
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch transit data', details: String(error) },
      { status: 500 }
    )
  }
}
