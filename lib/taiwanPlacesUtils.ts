// ============================================================
// TaiSync — Taiwan Places Utility Layer
// Fast, typed, memoized helpers for the offline dataset
// ============================================================

import { taiwanPlaces, type TaiwanPlace } from './taiwanPlaces'

// ─── O(1) lookup map ────────────────────────────────────────────────────────
const placeById = new Map<string, TaiwanPlace>(
  taiwanPlaces.map(p => [p.id, p])
)

// ─── Core lookups ────────────────────────────────────────────────────────────

export function getPlaceById(id: string): TaiwanPlace | undefined {
  return placeById.get(id)
}

export function getPlacesByCity(city: string): TaiwanPlace[] {
  const lc = city.toLowerCase()
  return taiwanPlaces.filter(p => p.city.toLowerCase() === lc)
}

export function getPlacesByCategory(
  category: TaiwanPlace['category']
): TaiwanPlace[] {
  return taiwanPlaces.filter(p => p.category === category)
}

export function getRecommendedPlaces(): TaiwanPlace[] {
  return taiwanPlaces.filter(p => p.priority === 'must_visit')
}

export function getPopularTaipeiPlaces(): TaiwanPlace[] {
  return taiwanPlaces.filter(
    p => p.city === 'Taipei' && p.priority === 'must_visit'
  )
}

// ─── Fuzzy search ─────────────────────────────────────────────────────────────

/**
 * Fuzzy-ish search over name, tags, city, and district.
 * Returns up to `limit` results sorted by relevance (name match first).
 */
export function searchPlaces(query: string, limit = 8): TaiwanPlace[] {
  if (!query.trim()) return []
  const lc = query.toLowerCase()

  const scored = taiwanPlaces.map(p => {
    const nameLc = p.name.toLowerCase()
    const districtLc = (p.district ?? '').toLowerCase()
    const cityLc = p.city.toLowerCase()
    const tagsJoined = p.tags.join(' ').toLowerCase()

    let score = 0
    if (nameLc === lc) score += 100
    else if (nameLc.startsWith(lc)) score += 80
    else if (nameLc.includes(lc)) score += 60
    if (districtLc.includes(lc)) score += 30
    if (cityLc.includes(lc)) score += 20
    if (tagsJoined.includes(lc)) score += 10
    if (p.priority === 'must_visit') score += 5
    if (p.priority === 'recommended') score += 2

    return { place: p, score }
  })

  return scored
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(s => s.place)
}

// ─── Nearby places (distance-based) ──────────────────────────────────────────

function haversineKm(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
  const R = 6371
  const dLat = (lat2 - lat1) * (Math.PI / 180)
  const dLng = (lng2 - lng1) * (Math.PI / 180)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function getNearbyPlaces(
  lat: number,
  lng: number,
  radiusKm = 5,
  limit = 10
): TaiwanPlace[] {
  return taiwanPlaces
    .map(p => ({
      place: p,
      dist: haversineKm(lat, lng, p.coordinates.lat, p.coordinates.lng),
    }))
    .filter(({ dist }) => dist <= radiusKm)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, limit)
    .map(({ place }) => place)
}

// ─── Recent places (localStorage) ────────────────────────────────────────────

const RECENT_KEY = 'taisync_recent_places'
const RECENT_MAX = 10

export function getRecentPlaces(): TaiwanPlace[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const ids: string[] = JSON.parse(raw)
    return ids
      .map(id => placeById.get(id))
      .filter((p): p is TaiwanPlace => p !== undefined)
  } catch {
    return []
  }
}

export function saveRecentPlace(id: string): void {
  if (typeof window === 'undefined') return
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    const ids: string[] = raw ? JSON.parse(raw) : []
    const updated = [id, ...ids.filter(i => i !== id)].slice(0, RECENT_MAX)
    localStorage.setItem(RECENT_KEY, JSON.stringify(updated))
  } catch {
    // ignore storage errors
  }
}

export function clearRecentPlaces(): void {
  if (typeof window === 'undefined') return
  localStorage.removeItem(RECENT_KEY)
}

// ─── Display helpers ──────────────────────────────────────────────────────────

export function getCategoryIcon(category: TaiwanPlace['category'] | string): string {
  const icons: Record<string, string> = {
    attraction:   '🏯',
    food:         '🍜',
    cafe:         '☕',
    shopping:     '🛍️',
    nature:       '🌿',
    museum:       '🏛️',
    temple:       '⛩️',
    photo_spot:   '📸',
    transit:      '🚆',
    accommodation:'🏨',
  }
  return icons[category] ?? '📍'
}

export function getCategoryLabel(category: TaiwanPlace['category'] | string): string {
  const labels: Record<string, string> = {
    attraction:   'Attraction',
    food:         'Food & Dining',
    cafe:         'Café',
    shopping:     'Shopping',
    nature:       'Nature',
    museum:       'Museum',
    temple:       'Temple',
    photo_spot:   'Photo Spot',
    transit:      'Transit Hub',
    accommodation:'Accommodation',
  }
  return labels[category] ?? category.replace(/_/g, ' ')
}

export function getPriorityLabel(priority: TaiwanPlace['priority']): string {
  switch (priority) {
    case 'must_visit':  return '⭐ Must Visit'
    case 'recommended': return '✅ Recommended'
    case 'optional':    return '📌 Optional'
    default: return priority
  }
}

export function getAddressString(place: TaiwanPlace): string {
  return [place.district, place.city, 'Taiwan']
    .filter(Boolean)
    .join(', ')
}
