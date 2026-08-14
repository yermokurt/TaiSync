'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { motion, AnimatePresence, useMotionValue, animate } from 'framer-motion'
import {
  MapPin, Plus, X, Share2, XCircle, Loader2, Users, Compass, Navigation,
  Calendar, Info, Train, ChevronDown, ChevronUp, Search, Filter,
} from 'lucide-react'
import dynamic from 'next/dynamic'
import { useTheme } from 'next-themes'
import { useLocationStore } from '@/lib/stores/useLocationStore'
import { usePlacesStore } from '@/lib/stores/usePlacesStore'
import { useItineraryStore } from '@/lib/stores/useItineraryStore'
import { useUIStore } from '@/lib/stores/useUIStore'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import Avatar from '@/components/shared/Avatar'
import BottomSheetModal from '@/components/shared/BottomSheetModal'
import type { Profile, TripMember } from '@/lib/types'
import { taiwanPlaces, type TaiwanPlace } from '@/lib/taiwanPlaces'
import { getCategoryIcon, getCategoryLabel, getPriorityLabel, getAddressString } from '@/lib/taiwanPlacesUtils'

// ─── Dynamic import — Leaflet must be client-side only ───────────────────────
const MapComponent = dynamic(() => import('@/components/map/GroupMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full rounded-2xl bg-slate-500/5 flex items-center justify-center min-h-[350px]">
      <div className="text-center">
        <Loader2 size={28} className="text-blue-500 animate-spin mx-auto mb-3" />
        <p className="text-xs text-slate-500 dark:text-slate-400">Loading interactive maps…</p>
      </div>
    </div>
  ),
})

// ─── Types ───────────────────────────────────────────────────────────────────

type TabState        = 'squad' | 'saved' | 'discover' | 'meetups' | 'routes'
type SheetHeightState = 'collapsed' | 'half' | 'expanded'
type DiscoverCategory = 'all' | TaiwanPlace['category']

// ─── Dataset category tab config ─────────────────────────────────────────────
const DATASET_CATS: { value: DiscoverCategory; label: string; emoji: string }[] = [
  { value: 'all',        label: 'All',       emoji: '🗺️' },
  { value: 'attraction', label: 'Attraction', emoji: '🏯' },
  { value: 'food',       label: 'Food',       emoji: '🍜' },
  { value: 'cafe',       label: 'Café',       emoji: '☕' },
  { value: 'shopping',   label: 'Shopping',   emoji: '🛍️' },
  { value: 'nature',     label: 'Nature',     emoji: '🌿' },
  { value: 'museum',     label: 'Museum',     emoji: '🏛️' },
  { value: 'temple',     label: 'Temple',     emoji: '⛩️' },
  { value: 'photo_spot', label: 'Photo',      emoji: '📸' },
  { value: 'transit',    label: 'Transit',    emoji: '🚆' },
]

// ─────────────────────────────────────────────────────────────────────────────
export default function MapPage() {
  const {
    memberLocations, meetupPoints, isSharing,
    fetchLocations, fetchMeetupPoints,
    startLocationSharing, stopLocationSharing,
    addMeetupPoint, deleteMeetupPoint,
    subscribeToChanges,
  } = useLocationStore()

  const { places, fetchPlaces, addPlace } = usePlacesStore()
  const { days, fetchItinerary }          = useItineraryStore()
  const { resolvedTheme }                 = useTheme()
  const isCreateMeetupOpen  = useUIStore(s => s.isCreateMeetupOpen)
  const openCreateMeetup    = useUIStore(s => s.openCreateMeetup)
  const closeCreateMeetup   = useUIStore(s => s.closeCreateMeetup)

  // ── Auth / trip state ─────────────────────────────────────────────────────
  const [tripId,  setTripId]  = useState<string | null>(null)
  const [userId,  setUserId]  = useState<string | null>(null)
  const [members, setMembers] = useState<(TripMember & { profile: Profile })[]>([])

  // ── Map interaction state ─────────────────────────────────────────────────
  const [pendingPin,          setPendingPin]         = useState<{ lat: number; lng: number } | null>(null)
  const [meetupTitle,         setMeetupTitle]         = useState('')
  const [meetupDesc,          setMeetupDesc]          = useState('')
  const [selectedMember,      setSelectedMember]      = useState<{ member: TripMember & { profile: Profile }; location: any } | null>(null)
  const [mapCenter,           setMapCenter]           = useState<[number, number] | null>(null)
  const [mapZoom,             setMapZoom]             = useState<number>(13)

  // ── Focused place IDs (bi-directional sync) ───────────────────────────────
  const [focusedPlaceId,        setFocusedPlaceId]        = useState<string | null>(null)
  const [focusedDatasetPlaceId, setFocusedDatasetPlaceId] = useState<string | null>(null)

  // ── MRT toggle ────────────────────────────────────────────────────────────
  const [mrtVisible, setMrtVisible] = useState(false)
  const [mapLanguage, setMapLanguage] = useState<'en' | 'zh'>('en')

  // ── Sheet / tab state ─────────────────────────────────────────────────────
  const [activeTab,        setActiveTab]        = useState<TabState>('discover')
  const [sheetState,       setSheetState]       = useState<SheetHeightState>('half')
  const [discoverCategory, setDiscoverCategory] = useState<DiscoverCategory>('all')
  const [discoverSearch,   setDiscoverSearch]   = useState('')
  const [selectedRouteDay, setSelectedRouteDay] = useState(1)

  // ── Sidebar scroll refs for map→sidebar sync ──────────────────────────────
  const sidebarScrollRef      = useRef<HTMLDivElement>(null)
  const mobileSheetScrollRef  = useRef<HTMLDivElement>(null)

  // ── Map directory sheet drag refs ─────────────────────────────────────────
  const sheetDragStartY          = useRef(0)
  const sheetDragStartSnap       = useRef<SheetHeightState>('half')
  const sheetDragStartTranslateY = useRef(0)
  const sheetDragMoved           = useRef(false)
  const sheetIsDragging          = useRef(false)
  const sheetEl                  = useRef<HTMLDivElement>(null)
  const sheetY                   = useMotionValue(0)

  const onSheetPointerDown = useCallback((e: React.PointerEvent) => {
    sheetIsDragging.current          = true
    sheetDragMoved.current           = false
    sheetDragStartY.current          = e.clientY
    sheetDragStartSnap.current       = sheetState
    sheetDragStartTranslateY.current = sheetY.get()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    e.preventDefault()
  }, [sheetState, sheetY])

  const onSheetPointerMove = useCallback((e: React.PointerEvent) => {
    if (!sheetIsDragging.current) return
    const delta = e.clientY - sheetDragStartY.current
    if (Math.abs(delta) > 4) {
      sheetDragMoved.current = true
    }
    const newY = Math.max(70, Math.min(window.innerHeight - 76, sheetDragStartTranslateY.current + delta))
    sheetY.set(newY)
  }, [sheetY])

  const onSheetPointerUp = useCallback((e: React.PointerEvent) => {
    if (!sheetIsDragging.current) return
    sheetIsDragging.current = false

    const finalY  = sheetY.get()
    const viewH   = window.innerHeight

    let nextState: SheetHeightState
    if (finalY < viewH * 0.35)      nextState = 'expanded'
    else if (finalY < viewH * 0.72) nextState = 'half'
    else                             nextState = 'collapsed'

    if (nextState === sheetState) {
      // Snap back to current state
      const targetY = nextState === 'collapsed' ? viewH - 76 : nextState === 'half' ? viewH - 320 : 70
      animate(sheetY, targetY, { type: 'spring', stiffness: 300, damping: 30 })
    } else {
      setSheetState(nextState)
    }
  }, [sheetState, sheetY])

  // Set initial position on mount
  useEffect(() => {
    sheetY.set(window.innerHeight - 320)
  }, [sheetY])

  // Synchronize sheetState to sheetY animation
  useEffect(() => {
    if (sheetIsDragging.current) return
    const viewH = window.innerHeight
    let targetY = viewH - 320
    if (sheetState === 'collapsed') {
      targetY = viewH - 76
    } else if (sheetState === 'half') {
      targetY = viewH - 320
    } else if (sheetState === 'expanded') {
      targetY = 70
    }
    animate(sheetY, targetY, { type: 'spring', stiffness: 300, damping: 30 })
  }, [sheetState, sheetY])

  // Lock body scroll when the mobile bottom sheet is fully expanded
  useEffect(() => {
    if (sheetState === 'expanded') {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => { document.body.style.overflow = prev }
    }
  }, [sheetState])

  // ── Default meetup pin coordinates if opened without map click ────────────
  useEffect(() => {
    if (isCreateMeetupOpen && !pendingPin) {
      setPendingPin({ lat: 25.0339, lng: 121.5644 })
    }
  }, [isCreateMeetupOpen, pendingPin])

  // ── Init: auth + data fetch ───────────────────────────────────────────────
  useEffect(() => {
    let active   = true
    let unsub: (() => void) | null = null

    const init = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!active || !user) return
      setUserId(user.id)

      const { data: member } = await supabase
        .from('trip_members').select('trip_id').eq('user_id', user.id).single()
      if (!active || !member) return
      setTripId(member.trip_id)

      const { data: membersData } = await supabase
        .from('trip_members').select('*, profile:profiles!user_id(*)').eq('trip_id', member.trip_id)
      if (!active) return
      setMembers((membersData ?? []) as any[])

      await Promise.all([
        fetchLocations(member.trip_id),
        fetchMeetupPoints(member.trip_id),
        fetchPlaces(member.trip_id, user.id),
        fetchItinerary(member.trip_id, user.id),
      ])

      if (!active) return
      unsub = subscribeToChanges(member.trip_id)
    }

    init()
    return () => {
      active = false
      unsub?.()
    }
  }, [])

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleToggleSharing = useCallback(() => {
    if (!tripId || !userId) return
    if (isSharing) stopLocationSharing()
    else startLocationSharing(tripId, userId)
  }, [tripId, userId, isSharing, startLocationSharing, stopLocationSharing])

  const handleMapClick = useCallback((lat: number, lng: number) => {
    setPendingPin({ lat, lng })
    openCreateMeetup()
  }, [openCreateMeetup])

  const handleAddMeetup = async () => {
    if (!tripId || !userId || !pendingPin || !meetupTitle) return
    await addMeetupPoint(tripId, userId, {
      title:       meetupTitle,
      description: meetupDesc,
      latitude:    pendingPin.lat,
      longitude:   pendingPin.lng,
    })
    closeCreateMeetup()
    setPendingPin(null)
    setMeetupTitle('')
    setMeetupDesc('')
  }

  // ── Quick-add dataset place to trip ──────────────────────────────────────
  const handleAddToTrip = useCallback(async (place: TaiwanPlace) => {
    if (!tripId || !userId) return
    const catMap: Record<string, string> = {
      nature: 'attraction', museum: 'attraction', temple: 'attraction',
      photo_spot: 'attraction', transit: 'other', accommodation: 'hotel',
    }
    await addPlace(tripId, userId, {
      name:            place.name,
      address:         getAddressString(place),
      latitude:        place.coordinates.lat,
      longitude:       place.coordinates.lng,
      category:        (catMap[place.category] ?? place.category) as any,
      priority:        (place.priority === 'must_visit' ? 'must_visit' : place.priority === 'recommended' ? 'high' : 'medium') as any,
      google_maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name)}`,
    })
  }, [tripId, userId, addPlace])

  // ── Map → Sidebar: dataset marker click → scroll sidebar into view ────────
  const handleDatasetMarkerClick = useCallback((id: string) => {
    setFocusedDatasetPlaceId(id)
    setActiveTab('discover')

    // Scroll the matching DOM row into view (desktop + mobile sheet)
    setTimeout(() => {
      const el = document.getElementById(`dataset-place-${id}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 200)
  }, [])

  // ── Map → Sidebar: saved place marker click ───────────────────────────────
  const handleSavedMarkerClick = useCallback((id: string) => {
    setFocusedPlaceId(id)
    setActiveTab('saved')
    setTimeout(() => {
      const el = document.getElementById(`saved-place-${id}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 200)
  }, [])

  // ── Derived ───────────────────────────────────────────────────────────────
  const isDark        = resolvedTheme === 'dark'
  const onlineMembers = useMemo(
    () => members.filter(m => memberLocations.some(l => l.user_id === m.user_id)),
    [members, memberLocations]
  )

  const filteredDataset = useMemo(() => {
    let list = taiwanPlaces
    if (discoverCategory !== 'all') list = list.filter(p => p.category === discoverCategory)
    if (discoverSearch.trim()) {
      const q = discoverSearch.toLowerCase()
      list = list.filter(p =>
        p.name.toLowerCase().includes(q) ||
        (p.district ?? '').toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q)
      )
    }
    return list
  }, [discoverCategory, discoverSearch])

  const currentRouteDayActivities = useMemo(() => {
    const day = days.find(d => d.day_number === selectedRouteDay)
    return day?.activities ? [...day.activities].sort((a, b) => a.sort_order - b.sort_order) : []
  }, [days, selectedRouteDay])

  // ── Sheet helpers ─────────────────────────────────────────────────────────
  const cycleSheetState = () => {
    if (sheetDragMoved.current) return
    if (sheetState === 'collapsed') setSheetState('half')
    else if (sheetState === 'half') setSheetState('expanded')
    else setSheetState('collapsed')
  }

  const getRelativeTime = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 1)  return 'just now'
    if (mins < 60) return `${mins}m ago`
    const h = Math.floor(mins / 60)
    if (h < 24)    return `${h}h ago`
    return `${Math.floor(h / 24)}d ago`
  }

  const getDistanceStr = (targetLat: number, targetLng: number): string | null => {
    const myLoc = memberLocations.find(l => l.user_id === userId)
    if (!myLoc) return null
    const R = 6371
    const dLat = (targetLat - myLoc.latitude)  * Math.PI / 180
    const dLon = (targetLng - myLoc.longitude) * Math.PI / 180
    const a = Math.sin(dLat / 2) ** 2
      + Math.cos(myLoc.latitude * Math.PI / 180)
      * Math.cos(targetLat     * Math.PI / 180)
      * Math.sin(dLon / 2) ** 2
    const d = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return d < 1 ? `${Math.round(d * 1000)}m away` : `${d.toFixed(1)}km away`
  }

  // ─── Shared sidebar panel content ─────────────────────────────────────────
  const renderTabContent = (scrollRef?: React.RefObject<HTMLDivElement | null>) => (
    <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">

      {/* SQUAD TAB */}
      {activeTab === 'squad' && (
        <div className="space-y-2.5">
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
            <Users size={11} /> Squad Presence ({onlineMembers.length} sharing location)
          </p>
          {members.map((m, i) => {
            const loc = memberLocations.find(l => l.user_id === m.user_id)
            const isSharing = !!loc
            const isCurrentUser = m.user_id === userId
            // Show as online if they have is_online flag set OR they're the current user
            const isOnline = isCurrentUser || (m.profile as any)?.is_online || isSharing
            return (
              <button
                key={m.user_id}
                disabled={!isSharing}
                onClick={() => {
                  if (loc) {
                    setMapCenter([loc.latitude, loc.longitude])
                    setMapZoom(16)
                    setSelectedMember({ member: m as any, location: loc })
                    setSheetState('half')
                  }
                }}
                className={cn(
                  "w-full flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-all duration-200 select-none",
                  isSharing
                    ? "glass-card bg-slate-500/5 hover:bg-slate-500/10 border-transparent hover:border-blue-500/20 active:scale-[0.99] cursor-pointer"
                    : isOnline
                    ? "glass-card bg-emerald-500/5 border-transparent opacity-90"
                    : "bg-slate-500/5 border-transparent opacity-60 cursor-not-allowed"
                )}
              >
                <Avatar profile={m.profile} size="sm" index={i} showStatus />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{m.profile?.full_name ?? 'Member'}</p>
                    {m.role === 'owner' && <span className="text-[8px] bg-amber-500/10 text-amber-500 px-1.5 py-0.5 rounded-full font-bold">Owner</span>}
                    {isCurrentUser && <span className="text-[8px] bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded-full font-bold">You</span>}
                  </div>
                  <p className="text-[10px] text-slate-400 truncate">{m.profile?.email}</p>
                </div>
                <span className={cn(
                  'text-[9px] px-2 py-0.5 rounded-full font-semibold shrink-0',
                  isSharing
                    ? 'bg-blue-500/10 text-blue-400'
                    : isOnline
                    ? 'bg-emerald-500/10 text-emerald-500'
                    : 'bg-slate-500/10 text-slate-400'
                )}>
                  {isSharing ? 'Sharing' : isOnline ? 'Online' : 'Offline'}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* SAVED PLACES TAB */}
      {activeTab === 'saved' && (
        <div className="space-y-2.5">
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
            <MapPin size={11} /> Your Saved Places ({places.length})
          </p>
          {places.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              <MapPin size={28} className="text-slate-300 mx-auto mb-2" />
              <p className="font-semibold">No places saved yet</p>
              <p className="text-[10px] mt-1 text-slate-500">Switch to Discover and add places from the Taiwan dataset.</p>
            </div>
          ) : (
            places.map(place => {
              const catEmoji: Record<string, string> = {
                food: '🍜', attraction: '🏯', shopping: '🛍️', night_market: '🏮',
                cafe: '☕', hotel: '🏨', convenience_store: '🏪', other: '📍',
              }
              const isFocused = focusedPlaceId === place.id
              return (
                <button
                  id={`saved-place-${place.id}`}
                  key={place.id}
                  onClick={() => {
                    setFocusedPlaceId(isFocused ? null : place.id)
                    setSheetState('half')
                  }}
                  className={cn(
                    'w-full text-left p-3 rounded-2xl glass-card flex gap-2.5 items-start transition-all duration-200',
                    isFocused
                      ? 'bg-blue-500/15 border-blue-500/30 shadow-md shadow-blue-500/10'
                      : 'bg-slate-500/5 border-transparent hover:border-blue-500/15 hover:bg-slate-500/10 active:scale-[0.98]'
                  )}
                >
                  <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 text-base"
                    style={{ background: isFocused ? 'rgba(59,130,246,0.2)' : 'rgba(100,116,139,0.1)' }}>
                    {catEmoji[place.category] ?? '📍'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className={cn('text-xs font-bold truncate', isFocused ? 'text-blue-500' : 'text-slate-800 dark:text-white')}>
                      {place.name}
                    </h4>
                    <p className="text-[10px] text-slate-400 truncate mt-0.5">{place.address ?? 'Tap to locate'}</p>
                  </div>
                  {isFocused && <div className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-2 shrink-0 animate-pulse" />}
                </button>
              )
            })
          )}
        </div>
      )}

      {/* DISCOVER TAB (dataset) */}
      {activeTab === 'discover' && (
        <div className="space-y-3">
          {/* Search */}
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              value={discoverSearch}
              onChange={e => setDiscoverSearch(e.target.value)}
              placeholder="Search Taiwan places…"
              className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-slate-500/10 dark:bg-slate-800/60 border border-slate-500/10 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </div>

          {/* Category pills */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-x">
            {DATASET_CATS.map(cat => (
              <button
                key={cat.value}
                onClick={() => setDiscoverCategory(cat.value)}
                className={cn(
                  'flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 transition-all border',
                  discoverCategory === cat.value
                    ? 'bg-blue-500 border-blue-500 text-white'
                    : 'bg-slate-500/5 border-slate-500/10 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                )}
              >
                <span>{cat.emoji}</span> {cat.label}
              </button>
            ))}
          </div>

          {/* Dataset list */}
          <div className="space-y-2">
            {filteredDataset.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No places found for "{discoverSearch}"</p>
            ) : (
              filteredDataset.map(place => {
                const isFocused = focusedDatasetPlaceId === place.id
                const already   = places.some(p => p.name.toLowerCase() === place.name.toLowerCase())
                return (
                  <div
                    id={`dataset-place-${place.id}`}
                    key={place.id}
                    className={cn(
                      'flex items-center gap-2.5 p-3 rounded-2xl glass-card transition-all duration-200 border',
                      isFocused
                        ? 'bg-blue-500/15 border-blue-500/30 shadow-sm shadow-blue-500/10'
                        : 'bg-slate-500/5 border-transparent hover:border-blue-500/15'
                    )}
                  >
                    <button
                      onClick={() => {
                        const next = isFocused ? null : place.id
                        setFocusedDatasetPlaceId(next)
                        setSheetState('half')
                      }}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                    >
                      <span className="text-xl shrink-0">{getCategoryIcon(place.category)}</span>
                      <div className="min-w-0 flex-1">
                        <h4 className={cn('text-xs font-bold truncate', isFocused ? 'text-blue-500' : 'text-slate-800 dark:text-white')}>
                          {place.name}
                        </h4>
                        <p className="text-[9px] text-slate-400 truncate mt-0.5">
                          {place.district ? `${place.district} · ` : ''}{place.city}
                          {place.estimatedVisitMinutes ? ` · ~${place.estimatedVisitMinutes}min` : ''}
                        </p>
                      </div>
                    </button>
                    {already ? (
                      <span className="text-[9px] bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-full font-bold shrink-0">Added</span>
                    ) : (
                      <button
                        onClick={() => handleAddToTrip(place)}
                        className="w-7 h-7 rounded-lg bg-blue-500/10 hover:bg-blue-500 text-blue-400 hover:text-white flex items-center justify-center shrink-0 transition-all active:scale-90"
                        title="Add to Trip"
                      >
                        <Plus size={14} />
                      </button>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* MEETUPS TAB */}
      {activeTab === 'meetups' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
              <MapPin size={11} className="text-rose-500" /> Active Meetups ({meetupPoints.length})
            </p>
            <button
              onClick={() => { setPendingPin({ lat: 25.0339, lng: 121.5644 }); openCreateMeetup() }}
              className="text-[10px] text-blue-400 font-bold flex items-center gap-1 hover:text-blue-300 transition-colors"
            >
              <Plus size={11} /> New Pin
            </button>
          </div>
          {meetupPoints.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              <p>No meetup pins set.</p>
              <p className="text-[10px] mt-1 text-slate-500">Tap anywhere on the map to drop a meetup pin.</p>
            </div>
          ) : (
            meetupPoints.map(point => (
              <div key={point.id} className="p-2.5 rounded-2xl glass-card bg-slate-500/5 border-transparent flex gap-3 items-center justify-between">
                <div className="flex gap-2.5 items-center min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-rose-500/10 flex items-center justify-center shrink-0">
                    <MapPin size={14} className="text-rose-500" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-slate-800 dark:text-white truncate">{point.title}</h4>
                    {point.description && <p className="text-[9px] text-slate-400 truncate mt-0.5">{point.description}</p>}
                  </div>
                </div>
                <button
                  onClick={() => deleteMeetupPoint(point.id)}
                  className="w-7 h-7 rounded-lg hover:bg-rose-500/10 text-slate-400 hover:text-rose-500 flex items-center justify-center shrink-0 transition-colors"
                >
                  <X size={12} />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* ROUTES TAB */}
      {activeTab === 'routes' && (
        <div className="space-y-3">
          <div className="flex gap-1 overflow-x-auto scrollbar-x pb-1 text-[10px] font-bold">
            {Array.from({ length: 6 }).map((_, i) => (
              <button
                key={i}
                onClick={() => setSelectedRouteDay(i + 1)}
                className={cn(
                  'px-3 py-1.5 rounded-lg shrink-0 transition-all',
                  selectedRouteDay === i + 1 ? 'bg-blue-500 text-white' : 'bg-slate-500/5 text-slate-400 hover:text-slate-600'
                )}
              >
                Day {i + 1}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            {currentRouteDayActivities.length === 0 ? (
              <p className="text-[10px] text-slate-400 py-6 text-center">No scheduled stops for Day {selectedRouteDay}</p>
            ) : (
              currentRouteDayActivities.map(act => (
                <div key={act.id} className="p-2.5 rounded-2xl glass-card bg-slate-500/5 border-transparent flex gap-2.5 items-start">
                  <div className="w-2 shrink-0 self-stretch flex flex-col items-center py-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                    <div className="w-0.5 flex-1 bg-slate-500/10 my-1 rounded-full" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-bold text-slate-800 dark:text-white truncate">{act.title}</h4>
                    <p className="text-[9px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <Navigation size={8} /> {act.start_time ? act.start_time.slice(0, 5) : 'Anytime'}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )

  // ─── Main render ─────────────────────────────────────────────────────────
  return (
    <div className="w-full h-[calc(100dvh-56px-72px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-120px)] relative overflow-hidden flex flex-col lg:flex-row lg:glass-card lg:border-white/5 lg:dark:border-white/10 lg:shadow-2xl">

      {/* ── DESKTOP LEFT SIDEBAR ──────────────────────────────────────────── */}
      <aside className="hidden lg:flex flex-col w-[380px] h-full border-r border-white/5 dark:border-white/10 shrink-0 bg-transparent overflow-hidden">

        {/* Console header */}
        <div className="p-4 border-b border-white/5 dark:border-white/10 shrink-0">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-white">Map Directory</h2>
              <p className="text-[10px] text-slate-400 mt-0.5">Taiwan 2026 · {taiwanPlaces.length} destinations</p>
            </div>
            <div className="flex -space-x-1.5">
              {onlineMembers.slice(0, 4).map((m, i) => (
                <Avatar key={m.user_id} profile={m.profile} size="sm" index={i} />
              ))}
            </div>
          </div>

          {/* Action row */}
          <div className="flex gap-2">
            <button
              onClick={handleToggleSharing}
              className={cn(
                'flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 font-bold text-xs transition-all border shadow-sm',
                isSharing
                  ? 'bg-rose-500/10 border-rose-500/20 text-rose-500'
                  : 'bg-gradient-to-r from-blue-500 to-cyan-500 border-transparent text-white'
              )}
            >
              {isSharing ? <><XCircle size={13} /> Stop</> : <><Share2 size={13} /> Share</>}
            </button>

            {/* Language Toggle */}
            <button
              onClick={() => setMapLanguage(l => l === 'en' ? 'zh' : 'en')}
              className="px-2.5 py-2 rounded-xl text-xs font-bold border bg-slate-500/5 border-slate-500/10 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-all flex items-center gap-1"
              title="Toggle Map Language"
            >
              🌐 {mapLanguage === 'en' ? 'EN' : 'ZH'}
            </button>

            {/* MRT toggle — desktop toolbar */}
            <button
              onClick={() => setMrtVisible(v => !v)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all',
                mrtVisible
                  ? 'bg-red-500/15 border-red-500/30 text-red-400'
                  : 'bg-slate-500/5 border-slate-500/10 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              )}
              title="Toggle MRT Lines"
            >
              <Train size={13} />
              <span>MRT</span>
            </button>
          </div>
        </div>

        {/* Tab bar */}
        <div className="flex p-2 border-b border-white/5 dark:border-white/10 bg-slate-500/5 text-xs shrink-0">
          {(['discover', 'saved', 'squad', 'meetups', 'routes'] as TabState[]).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'flex-1 py-1.5 rounded-lg font-bold capitalize transition-all text-center text-[10px]',
                activeTab === tab
                  ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              )}
            >
              {tab === 'discover' ? '🗺️' : tab === 'saved' ? '📌' : tab === 'squad' ? '👥' : tab === 'meetups' ? '📍' : '🛣️'}
              <span className="hidden xl:inline ml-1">{tab}</span>
            </button>
          ))}
        </div>

        {/* Scrollable content */}
        {renderTabContent(sidebarScrollRef)}
      </aside>

      {/* ── MAP WORKSPACE ─────────────────────────────────────────────────── */}
      <div className="flex-1 h-full relative z-0">

        {/* Mobile floating controls — FIXED to viewport so z-0 map container doesn't clip them */}
        <div className="fixed top-[calc(env(safe-area-inset-top,0px)+56px+16px)] right-4 z-[800] flex flex-col gap-2 lg:hidden">
          <button
            onClick={handleToggleSharing}
            className={cn(
              'w-10 h-10 rounded-full flex items-center justify-center shadow-lg border transition-all',
              isSharing
                ? 'bg-rose-500 border-rose-600 text-white animate-pulse'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            )}
            title={isSharing ? 'Stop sharing' : 'Share location'}
          >
            <Share2 size={16} />
          </button>

          {/* Language Toggle (Mobile) */}
          <button
            onClick={() => setMapLanguage(l => l === 'en' ? 'zh' : 'en')}
            className="w-10 h-10 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shadow-lg font-bold text-xs"
            title="Toggle Map Language"
          >
            {mapLanguage === 'en' ? 'EN' : 'ZH'}
          </button>

          {/* MRT toggle chip (mobile) */}
          <button
            onClick={() => setMrtVisible(v => !v)}
            className={cn(
              'w-10 h-10 rounded-full flex items-center justify-center shadow-lg border transition-all',
              mrtVisible
                ? 'bg-red-500 border-red-600 text-white'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            )}
            title="Toggle MRT Lines"
          >
            <Train size={16} />
          </button>

          {/* FAB: hidden when create-meetup modal is open */}
          {!isCreateMeetupOpen && (
            <button
              onClick={() => { setPendingPin({ lat: 25.0339, lng: 121.5644 }); openCreateMeetup() }}
              className="w-10 h-10 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shadow-lg"
              title="Add Meetup Pin"
            >
              <Plus size={18} />
            </button>
          )}
        </div>

        {/* The map */}
        <MapComponent
          memberLocations={memberLocations}
          meetupPoints={meetupPoints}
          members={members}
          onMapClick={handleMapClick}
          onDeleteMeetup={deleteMeetupPoint}
          userId={userId ?? ''}
          isDark={isDark}
          mrtVisible={mrtVisible}
          mapLanguage={mapLanguage}
          onSelectMember={(member, location) => setSelectedMember({ member: member as any, location })}
          centerCoords={mapCenter}
          zoom={mapZoom}
          savedPlaces={places}
          focusedPlaceId={focusedPlaceId}
          focusedDatasetPlaceId={focusedDatasetPlaceId}
          onSavedPlaceMarkerClick={handleSavedMarkerClick}
          onDatasetPlaceMarkerClick={handleDatasetMarkerClick}
          onAddToTrip={handleAddToTrip}
        />

        {/* Selected member overlay card */}
        <AnimatePresence>
          {selectedMember && (
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              className="absolute bottom-5 left-5 right-5 md:left-5 md:right-auto md:w-80 z-30 glass-card p-4 border-white/10 shadow-2xl flex flex-col gap-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar profile={selectedMember.member.profile} size="md" />
                  <div>
                    <h3 className="text-sm font-black text-slate-800 dark:text-white leading-tight">
                      {selectedMember.member.profile?.full_name ?? 'Member'}
                    </h3>
                    <p className="text-[10px] text-slate-400 font-semibold mt-0.5">
                      Last seen {getRelativeTime(selectedMember.location.updated_at)}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedMember(null)}
                  className="w-7 h-7 rounded-full bg-slate-500/10 hover:bg-slate-500/20 text-slate-400 flex items-center justify-center"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="bg-black/5 dark:bg-white/5 p-3 rounded-2xl border border-white/5 text-xs space-y-1.5 font-semibold text-slate-600 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Coordinates</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    {selectedMember.location.latitude.toFixed(5)}, {selectedMember.location.longitude.toFixed(5)}
                  </span>
                </div>
                {getDistanceStr(selectedMember.location.latitude, selectedMember.location.longitude) && (
                  <div className="flex justify-between">
                    <span>Distance from me</span>
                    <span className="text-primary font-bold">
                      {getDistanceStr(selectedMember.location.latitude, selectedMember.location.longitude)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setMapCenter([selectedMember.location.latitude, selectedMember.location.longitude])
                    setMapZoom(16)
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white text-[11px] font-bold shadow-md hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-1.5"
                >
                  <Navigation size={12} /> Center Map
                </button>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${selectedMember.location.latitude},${selectedMember.location.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2.5 rounded-xl bg-slate-500/10 hover:bg-slate-500/20 text-slate-700 dark:text-slate-200 text-[11px] font-bold border border-slate-500/10 flex items-center justify-center gap-1.5 transition-all"
                >
                  <Compass size={12} /> Navigate
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── MOBILE BOTTOM SHEET ──────────────────────────────────────────── */}
      <AnimatePresence>
        <motion.div
          ref={sheetEl}
          className="lg:hidden fixed inset-x-0 bottom-[calc(var(--nav-height,72px)+env(safe-area-inset-bottom))] z-40 bg-[var(--bg-base)] border-t border-white/10 shadow-[0_-10px_35px_rgba(0,0,0,0.15)] rounded-t-3xl overflow-hidden flex flex-col"
          style={{ y: sheetY, height: 'calc(100dvh - 120px)' }}
        >
          {/* Draggable grab handle */}
          <div
            className="w-full py-3 flex justify-center items-center cursor-grab active:cursor-grabbing touch-none select-none border-b border-transparent"
            style={{ touchAction: 'none' }}
            onPointerDown={onSheetPointerDown}
            onPointerMove={onSheetPointerMove}
            onPointerUp={onSheetPointerUp}
            onPointerCancel={onSheetPointerUp}
            onClick={cycleSheetState}
          >
            <div className="w-11 h-1.5 rounded-full bg-slate-500/30" />
          </div>

          {/* Sheet header status bar */}
          <div className="flex px-4 pb-2 items-center justify-between shrink-0">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Map Directory</span>
            <div className="flex items-center gap-2">
              {mrtVisible && (
                <span className="text-[9px] text-red-400 font-bold bg-red-500/10 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Train size={9} /> MRT ON
                </span>
              )}
              <span className="text-[10px] text-blue-400 font-extrabold bg-blue-500/10 px-2 py-0.5 rounded-full">
                {onlineMembers.length} Tracking
              </span>
            </div>
          </div>

          {/* Tab bar */}
          <div className="flex p-2 bg-slate-500/5 text-xs shrink-0">
            {(['discover', 'saved', 'squad', 'meetups', 'routes'] as TabState[]).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  'flex-1 py-2 rounded-xl font-bold capitalize transition-all text-center text-[10px]',
                  activeTab === tab
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                )}
              >
                {tab === 'discover' ? '🗺️' : tab === 'saved' ? '📌' : tab === 'squad' ? '👥' : tab === 'meetups' ? '📍' : '🛣️'}
              </button>
            ))}
          </div>

          {/* Sheet content */}
          {renderTabContent(mobileSheetScrollRef)}
        </motion.div>
      </AnimatePresence>

      {/* ── CREATE MEETUP MODAL — draggable bottom sheet on mobile, dialog on desktop ── */}
      <BottomSheetModal
        isOpen={isCreateMeetupOpen}
        onClose={closeCreateMeetup}
        title="Drop Meetup Pin"
        initialSnap="half"
      >
        {pendingPin && (
          <p className="text-[10px] text-slate-400 mb-4 font-mono bg-slate-500/5 px-3 py-2 rounded-xl border border-slate-500/10">
            📍 {pendingPin.lat.toFixed(5)}, {pendingPin.lng.toFixed(5)}
          </p>
        )}
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Title *</label>
            <input
              value={meetupTitle}
              onChange={e => setMeetupTitle(e.target.value)}
              placeholder="e.g. Meet at Taipei 101 entrance"
              className="input-base"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Notes</label>
            <input
              value={meetupDesc}
              onChange={e => setMeetupDesc(e.target.value)}
              placeholder="Optional details…"
              className="input-base"
            />
          </div>
          <button
            onClick={handleAddMeetup}
            disabled={!meetupTitle}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-sm shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Drop Pin
          </button>
        </div>
      </BottomSheetModal>
    </div>
  )
}
