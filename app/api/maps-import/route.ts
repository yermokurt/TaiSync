import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const { url } = await request.json()

    if (!url || !url.includes('maps.app.goo.gl') && !url.includes('maps.google.com')) {
      return NextResponse.json({ error: 'Invalid Google Maps URL' }, { status: 400 })
    }

    // Fetch the shared list page
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
    })

    if (!response.ok) {
      throw new Error(`Failed to fetch: ${response.status}`)
    }

    const html = await response.text()

    // Try to extract place data from the HTML
    // Google Maps embeds data in window.APP_INITIALIZATION_STATE
    const places = extractPlacesFromHtml(html)

    return NextResponse.json({
      places,
      count: places.length,
      message: places.length > 0 
        ? `Found ${places.length} places` 
        : 'No places could be extracted. Try adding places manually.',
    })
  } catch (error) {
    console.error('Maps import error:', error)
    return NextResponse.json(
      { 
        error: 'Failed to import from Google Maps. The shared list may be private or the format may have changed.',
        places: [],
        count: 0,
      },
      { status: 200 } // Return 200 so the client can show a graceful message
    )
  }
}

interface ImportedPlace {
  name: string
  address?: string
  latitude?: number
  longitude?: number
  google_maps_url?: string
  category?: string
}

function extractPlacesFromHtml(html: string): ImportedPlace[] {
  const places: ImportedPlace[] = []

  try {
    // Method 1: Look for place data in JSON-LD
    const jsonLdMatches = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)
    if (jsonLdMatches) {
      for (const match of jsonLdMatches) {
        try {
          const json = JSON.parse(match.replace(/<script type="application\/ld\+json">/, '').replace(/<\/script>/, ''))
          if (json.name && json['@type']) {
            places.push({
              name: json.name,
              address: json.address?.streetAddress,
              google_maps_url: json.url,
            })
          }
        } catch {}
      }
    }

    // Method 2: Extract from APP_INITIALIZATION_STATE
    const stateMatch = html.match(/window\.APP_INITIALIZATION_STATE\s*=\s*([\s\S]*?);\s*window/)
    if (stateMatch) {
      try {
        // The state contains complex nested arrays
        // Look for patterns like ["Place Name", null, [lat, lng]]
        const coordMatches = html.match(/\["([^"]+)",null,\[(-?\d+\.\d+),(-?\d+\.\d+)\]/g)
        if (coordMatches) {
          for (const match of coordMatches) {
            const parts = match.match(/\["([^"]+)",null,\[(-?\d+\.\d+),(-?\d+\.\d+)\]/)
            if (parts) {
              places.push({
                name: parts[1],
                latitude: parseFloat(parts[2]),
                longitude: parseFloat(parts[3]),
              })
            }
          }
        }
      } catch {}
    }

    // Method 3: Look for meta tags with place info
    const titleMatch = html.match(/<title>([^<]+)<\/title>/)
    if (titleMatch && places.length === 0) {
      const title = titleMatch[1].replace(' - Google Maps', '').replace(' · Google Maps', '')
      if (title && title !== 'Google Maps') {
        places.push({ name: title })
      }
    }

    // Deduplicate
    const seen = new Set<string>()
    return places.filter((p) => {
      if (!p.name || seen.has(p.name)) return false
      seen.add(p.name)
      return true
    })
  } catch (error) {
    console.error('Parse error:', error)
    return []
  }
}
