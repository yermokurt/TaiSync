'use client'

import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, Search, Filter, MapPin, Download, X, ChevronDown, Star, Trash2, Edit2, AlertCircle, Loader2, ExternalLink, SortAsc } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { usePlacesStore } from '@/lib/stores/usePlacesStore'
import { useUIStore } from '@/lib/stores/useUIStore'
import { createClient } from '@/lib/supabase/client'
import { getCategoryColor, getCategoryLabel, cn } from '@/lib/utils'
import Avatar from '@/components/shared/Avatar'
import type { PlaceCategory, PlacePriority } from '@/lib/types'

import { searchPlaces, getRecentPlaces, saveRecentPlace, getCategoryIcon, getAddressString } from '@/lib/taiwanPlacesUtils'
import type { TaiwanPlace } from '@/lib/taiwanPlaces'

const CATEGORIES: { value: PlaceCategory | 'all'; label: string; emoji: string }[] = [
  { value: 'all', label: 'All', emoji: '🗺️' },
  { value: 'food', label: 'Food', emoji: '🍜' },
  { value: 'attraction', label: 'Attraction', emoji: '🏯' },
  { value: 'shopping', label: 'Shopping', emoji: '🛍️' },
  { value: 'night_market', label: 'Night Market', emoji: '🏮' },
  { value: 'cafe', label: 'Café', emoji: '☕' },
  { value: 'hotel', label: 'Hotel', emoji: '🏨' },
  { value: 'convenience_store', label: '7-Eleven', emoji: '🏪' },
  { value: 'other', label: 'Other', emoji: '📍' },
]

const PRIORITIES: { value: PlacePriority; label: string; color: string }[] = [
  { value: 'must_visit', label: 'Must Visit', color: 'text-rose-600 bg-rose-50' },
  { value: 'high', label: 'High', color: 'text-orange-600 bg-orange-50' },
  { value: 'medium', label: 'Medium', color: 'text-amber-600 bg-amber-50' },
  { value: 'low', label: 'Low', color: 'text-gray-500 bg-gray-50' },
]

const placeSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  address: z.string().optional(),
  category: z.enum(['food', 'attraction', 'shopping', 'night_market', 'cafe', 'hotel', 'convenience_store', 'other']),
  priority: z.enum(['low', 'medium', 'high', 'must_visit']),
  notes: z.string().optional(),
  assigned_day: z.coerce.number().min(1).max(6).optional().or(z.literal('')),
  google_maps_url: z.string().url().optional().or(z.literal('')),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
})

type PlaceFormValues = z.infer<typeof placeSchema>

export default function PlacesPage() {
  const { places, isLoading, fetchPlaces, addPlace, updatePlace, deletePlace, subscribeToChanges } = usePlacesStore()
  const isAddPlaceOpen = useUIStore(s => s.isAddPlaceOpen)
  const openAddPlace = useUIStore(s => s.openAddPlace)
  const closeAddPlace = useUIStore(s => s.closeAddPlace)

  const [tripId, setTripId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<PlaceCategory | 'all'>('all')
  const [sortBy, setSortBy] = useState<'priority' | 'name' | 'day'>('priority')
  const [showImportModal, setShowImportModal] = useState(false)
  const [editingPlace, setEditingPlace] = useState<string | null>(null)
  const [deletingPlace, setDeletingPlace] = useState<string | null>(null)
  const [importUrl, setImportUrl] = useState('')
  const [importLoading, setImportLoading] = useState(false)
  const [importResults, setImportResults] = useState<any[]>([])
  const [importError, setImportError] = useState<string | null>(null)
  const [selectedImports, setSelectedImports] = useState<Set<number>>(new Set())
  const [showPresets, setShowPresets] = useState(false)
  const [recentPlaces, setRecentPlaces] = useState<TaiwanPlace[]>([])

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<PlaceFormValues>({
    resolver: zodResolver(placeSchema) as any,
    defaultValues: { category: 'other', priority: 'medium' },
  })

  const nameValue = watch('name') || ''

  // Load recent places on mount
  useEffect(() => {
    setRecentPlaces(getRecentPlaces())
  }, [])

  // Dataset fuzzy search
  const datasetResults = useMemo(() => {
    if (!nameValue || nameValue.length < 1) return []
    return searchPlaces(nameValue, 6)
  }, [nameValue])

  // Autocomplete entries: show recents when empty, results when typing
  const autocompleteItems = nameValue.length >= 1 ? datasetResults : recentPlaces.slice(0, 4)

  // Clear or reset form when modal is opened for a new item
  useEffect(() => {
    if (isAddPlaceOpen && !editingPlace) {
      reset({
        name: '',
        address: '',
        category: 'other',
        priority: 'medium',
        notes: '',
        assigned_day: '',
        google_maps_url: '',
        latitude: undefined,
        longitude: undefined,
      })
    }
  }, [isAddPlaceOpen, editingPlace])

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | null = null

    const init = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!active || !user) return
      setUserId(user.id)
      const { data: member } = await supabase.from('trip_members').select('trip_id').eq('user_id', user.id).single()
      if (!active || !member) return
      setTripId(member.trip_id)

      await fetchPlaces(member.trip_id, user.id)

      if (!active) return
      unsubscribe = subscribeToChanges(member.trip_id, user.id)
    }
    init()

    return () => {
      active = false
      if (unsubscribe) {
        unsubscribe()
      }
    }
  }, [])

  const filteredPlaces = useMemo(() => {
    let filtered = places
    if (search) filtered = filtered.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) || p.address?.toLowerCase().includes(search.toLowerCase()))
    if (selectedCategory !== 'all') filtered = filtered.filter(p => p.category === selectedCategory)
    const priorityOrder = { must_visit: 0, high: 1, medium: 2, low: 3 }
    if (sortBy === 'priority') filtered = [...filtered].sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority])
    else if (sortBy === 'name') filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name))
    else if (sortBy === 'day') filtered = [...filtered].sort((a, b) => (a.assigned_day ?? 99) - (b.assigned_day ?? 99))
    return filtered
  }, [places, search, selectedCategory, sortBy])

  const onSubmit = async (data: PlaceFormValues) => {
    if (!tripId || !userId) return
    const payload = {
      ...data,
      assigned_day: data.assigned_day ? Number(data.assigned_day) : undefined,
      google_maps_url: data.google_maps_url || undefined,
      latitude: data.latitude,
      longitude: data.longitude,
    }
    if (editingPlace) {
      await updatePlace(editingPlace, payload, userId)
    } else {
      await addPlace(tripId, userId, payload)
    }
    reset()
    closeAddPlace()
    setEditingPlace(null)
  }

  const handleEdit = (place: any) => {
    setValue('name', place.name)
    setValue('address', place.address ?? '')
    setValue('category', place.category)
    setValue('priority', place.priority)
    setValue('notes', place.notes ?? '')
    setValue('assigned_day', place.assigned_day ?? '')
    setValue('google_maps_url', place.google_maps_url ?? '')
    setValue('latitude', place.latitude)
    setValue('longitude', place.longitude)
    setEditingPlace(place.id)
    openAddPlace()
  }

  const handleDelete = async (id: string) => {
    await deletePlace(id, userId ?? undefined)
    setDeletingPlace(null)
  }

  const handleImport = async () => {
    if (!importUrl || !tripId || !userId) return
    setImportLoading(true)
    setImportError(null)
    try {
      const res = await fetch('/api/maps-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: importUrl }),
      })
      const data = await res.json()
      if (data.places?.length > 0) {
        setImportResults(data.places)
        setSelectedImports(new Set(data.places.map((_: any, i: number) => i)))
      } else {
        setImportError(data.error ?? data.message ?? 'No places found. Try adding places manually.')
      }
    } catch {
      setImportError('Failed to connect. Check your internet connection.')
    }
    setImportLoading(false)
  }

  const handleConfirmImport = async () => {
    if (!tripId || !userId) return
    const toImport = importResults.filter((_, i) => selectedImports.has(i))
    for (const place of toImport) {
      await addPlace(tripId, userId, {
        name: place.name,
        address: place.address,
        latitude: place.latitude,
        longitude: place.longitude,
        google_maps_url: place.google_maps_url,
        category: 'other',
        priority: 'medium',
        imported: true,
      } as any)
    }
    setShowImportModal(false)
    setImportUrl('')
    setImportResults([])
  }

  const categoryGlows: Record<string, string> = {
    food: 'bg-gradient-to-br from-orange-500/5 dark:from-orange-500/10 to-transparent hover:border-orange-500/20',
    attraction: 'bg-gradient-to-br from-purple-500/5 dark:from-purple-500/10 to-transparent hover:border-purple-500/20',
    shopping: 'bg-gradient-to-br from-pink-500/5 dark:from-pink-500/10 to-transparent hover:border-pink-500/20',
    night_market: 'bg-gradient-to-br from-amber-500/5 dark:from-amber-500/10 to-transparent hover:border-amber-500/20',
    cafe: 'bg-gradient-to-br from-yellow-600/5 dark:from-yellow-600/10 to-transparent hover:border-yellow-600/20',
    hotel: 'bg-gradient-to-br from-blue-500/5 dark:from-blue-500/10 to-transparent hover:border-blue-500/20',
    convenience_store: 'bg-gradient-to-br from-emerald-500/5 dark:from-emerald-500/10 to-transparent hover:border-emerald-500/20',
    other: 'bg-gradient-to-br from-gray-500/5 dark:from-gray-500/10 to-transparent hover:border-gray-500/20',
  }

  const priorityGlows: Record<string, string> = {
    must_visit: 'bg-rose-500/10 text-rose-500 border-rose-500/20 shadow-[0_0_12px_rgba(244,63,94,0.15)] dark:bg-rose-500/20',
    high: 'bg-orange-500/10 text-orange-500 border-orange-500/20 dark:bg-orange-500/20',
    medium: 'bg-amber-500/10 text-amber-500 border-amber-500/20 dark:bg-amber-500/20',
    low: 'bg-gray-500/10 text-gray-500 border-gray-500/20 dark:bg-gray-500/20',
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-base)] pb-32">
      {/* Header area */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] lg:top-0 z-20 bg-[var(--bg-base)]/80 backdrop-blur-md px-4 pt-3 pb-2 border-b border-[var(--glass-border)]">
        {/* Search + Import */}
        <div className="flex gap-2 mb-3">
          <div className="flex-1 relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search places..."
              className="w-full rounded-xl pl-9 pr-4 py-2.5 text-sm outline-none border border-[var(--glass-border)] bg-[var(--glass-bg)] text-[var(--text-primary)] focus:ring-2 focus:ring-primary/20 focus:border-primary/50 transition-all duration-200"
            />
          </div>
          <button
            onClick={() => setShowImportModal(true)}
            className="w-10 h-10 rounded-xl glass flex items-center justify-center text-primary shrink-0 hover:bg-primary/15 active:scale-95 transition-all"
            title="Import from Google Maps"
          >
            <Download size={18} />
          </button>
          <button
            onClick={() => setSortBy(s => s === 'priority' ? 'name' : s === 'name' ? 'day' : 'priority')}
            className="w-10 h-10 rounded-xl glass flex items-center justify-center text-gray-500 dark:text-gray-400 shrink-0 hover:bg-black/5 dark:hover:bg-white/5 active:scale-95 transition-all"
            title={`Sort: ${sortBy}`}
          >
            <SortAsc size={18} />
          </button>
        </div>

        {/* Category pills */}
        <div className="flex gap-2 overflow-x-auto scrollbar-x pb-1 select-none">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.value}
              onClick={() => setSelectedCategory(cat.value as any)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all border',
                selectedCategory === cat.value
                  ? 'bg-primary text-white border-primary/25 shadow-md shadow-primary/20'
                  : 'bg-[var(--glass-bg)] border-[var(--glass-border)] text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'
              )}
            >
              <span>{cat.emoji}</span>
              <span>{cat.label}</span>
              {cat.value !== 'all' && (
                <span className={cn('text-[9px] px-1.5 rounded-full font-bold', selectedCategory === cat.value ? 'bg-white/20 text-white' : 'bg-black/5 dark:bg-white/10 text-gray-500 dark:text-gray-400')}>
                  {places.filter(p => p.category === cat.value).length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="px-4 pt-1">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="text-primary animate-spin" />
          </div>
        ) : filteredPlaces.length === 0 ? (
          search ? (
            <div className="flex flex-col items-center justify-center py-20 text-center select-none">
              <div className="w-20 h-20 rounded-3xl bg-[var(--glass-bg)] border border-[var(--glass-border)] flex items-center justify-center mb-5 shadow-inner">
                <MapPin size={32} className="text-gray-400 dark:text-gray-600" />
              </div>
              <p className="text-gray-800 dark:text-white font-bold text-lg">No places found</p>
              <p className="text-gray-500 dark:text-gray-400 text-sm mt-1 max-w-xs mx-auto font-medium">
                Try a different search query
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center py-12 text-center select-none max-w-md mx-auto">
              <div className="w-16 h-16 rounded-3xl bg-[var(--glass-bg)] border border-[var(--glass-border)] flex items-center justify-center mb-5 shadow-inner animate-pulse">
                <MapPin size={28} className="text-gray-400 dark:text-gray-600" />
              </div>
              <p className="text-slate-800 dark:text-white font-black text-lg">No places added yet</p>
              <p className="text-slate-500 dark:text-slate-500 text-xs mt-1 max-w-xs mx-auto font-semibold leading-relaxed">
                Taiwan tip: Grouping your places by district (like Wanhua or Xinyi) saves travel time!
              </p>

              <div className="w-full mt-8 space-y-2.5 text-left">
                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-3">⭐ Popular Taiwan Destinations</p>
                {[
                  { id: 'taipei-101', name: 'Taipei 101', address: 'Xinyi District, Taipei', lat: 25.033964, lng: 121.564468, cat: 'attraction' as const, pri: 'must_visit' as const, emoji: '🏯' },
                  { id: 'jiufen-old-street', name: 'Jiufen Old Street', address: 'Ruifang District, New Taipei', lat: 25.1088, lng: 121.8438, cat: 'attraction' as const, pri: 'must_visit' as const, emoji: '🏮' },
                  { id: 'shilin-night-market', name: 'Shilin Night Market', address: 'Shilin District, Taipei', lat: 25.087962, lng: 121.524483, cat: 'night_market' as const, pri: 'must_visit' as const, emoji: '🍜' },
                  { id: 'elephant-mountain', name: 'Elephant Mountain', address: 'Xinyi District, Taipei', lat: 25.027376, lng: 121.570776, cat: 'attraction' as const, pri: 'must_visit' as const, emoji: '📸' },
                  { id: 'sun-moon-lake', name: 'Sun Moon Lake', address: 'Yuchi Township, Nantou', lat: 23.8569, lng: 120.9161, cat: 'attraction' as const, pri: 'must_visit' as const, emoji: '🌊' },
                ].map(sug => (
                  <div key={sug.id} className="p-3.5 rounded-2xl glass-card bg-slate-500/5 hover:bg-slate-500/10 border-transparent hover:border-blue-500/15 flex gap-3 items-center justify-between transition-all">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="text-xl shrink-0">{sug.emoji}</span>
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-slate-800 dark:text-white truncate">{sug.name}</h4>
                        <p className="text-[9px] text-slate-400 truncate mt-0.5 font-medium">{sug.address}</p>
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        if (tripId && userId) {
                          await addPlace(tripId, userId, {
                            name: sug.name,
                            address: sug.address,
                            latitude: sug.lat,
                            longitude: sug.lng,
                            category: sug.cat,
                            priority: sug.pri,
                            google_maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(sug.name)}`,
                          })
                          saveRecentPlace(sug.id)
                        }
                      }}
                      className="w-8 h-8 rounded-xl bg-blue-500/10 hover:bg-blue-500 text-blue-400 hover:text-white flex items-center justify-center shrink-0 transition-all active:scale-90"
                      title="Quick Add to Trip"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )
        ) : (
          <div className="mt-2">
            <div className="flex items-center justify-between mb-3 select-none px-1">
              <p className="text-xs text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">
                {filteredPlaces.length} destination{filteredPlaces.length !== 1 ? 's' : ''} {sortBy !== 'priority' && ` · sorted by ${sortBy}`}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredPlaces.map((place, idx) => (
                <motion.div
                  key={place.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.03, type: 'spring', stiffness: 350, damping: 28 }}
                  whileHover={{ y: -3 }}
                  className={cn(
                    'glass-card p-5 border border-[var(--glass-border)] bg-[var(--card-bg)] hover:bg-[var(--glass-bg)] h-full flex flex-col justify-between transition-all duration-300',
                    categoryGlows[place.category] || categoryGlows.other
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <h3 className="font-bold text-gray-900 dark:text-white text-base leading-snug line-clamp-1">{place.name}</h3>
                      <span className={cn('category-chip text-[9px] font-bold py-0.5 border shrink-0 bg-white/10 dark:bg-white/5 border-white/20 select-none')}>
                        {CATEGORIES.find(c => c.value === place.category)?.emoji} {getCategoryLabel(place.category)}
                      </span>
                    </div>
                    {place.address && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1.5 mt-1 leading-relaxed font-medium">
                        <MapPin size={12} className="shrink-0 text-primary" />
                        <span className="truncate">{place.address}</span>
                      </p>
                    )}
                    {place.notes && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-3 bg-black/5 dark:bg-white/5 p-2.5 rounded-xl border border-white/5 line-clamp-2 leading-relaxed">
                        {place.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-100 dark:border-white/5 select-none">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={cn('text-[9px] px-2 py-0.5 rounded-full border font-bold uppercase tracking-wider', priorityGlows[place.priority])}>
                        {place.priority === 'must_visit' ? '⭐ Must Visit' : place.priority}
                      </span>
                      {place.assigned_day && (
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-bold uppercase tracking-wider">
                          Day {place.assigned_day}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => handleEdit(place)} className="w-8 h-8 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-primary/15 hover:text-primary active:scale-90 transition-all flex items-center justify-center text-gray-500 dark:text-gray-400">
                        <Edit2 size={13} />
                      </button>
                      <button onClick={() => setDeletingPlace(place.id)} className="w-8 h-8 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-red-500/15 hover:text-red-500 active:scale-90 transition-all flex items-center justify-center text-gray-500 dark:text-gray-400">
                        <Trash2 size={13} />
                      </button>
                      {place.google_maps_url && (
                        <a href={place.google_maps_url} target="_blank" rel="noopener noreferrer" className="w-8 h-8 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-primary/15 hover:text-primary active:scale-90 transition-all flex items-center justify-center text-gray-500 dark:text-gray-400">
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Place Modal */}
      <AnimatePresence>
        {isAddPlaceOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" onClick={() => { closeAddPlace(); setEditingPlace(null); reset() }} />
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 400, damping: 40 }} className="bottom-sheet">
              <div className="bottom-sheet-handle" />
              <div className="px-4 pb-6 max-h-[85dvh] overflow-y-auto">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-semibold text-gray-800 dark:text-white">{editingPlace ? 'Edit Place' : 'Add Place'}</h2>
                  <button onClick={() => { closeAddPlace(); setEditingPlace(null); reset() }} className="w-8 h-8 rounded-full bg-gray-100 dark:bg-white/5 flex items-center justify-center text-gray-500 dark:text-gray-400">
                    <X size={16} />
                  </button>
                </div>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
                  <div className="relative">
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mb-1">Place Name *</label>
                    <input 
                      {...register('name')} 
                      placeholder="e.g. Shilin Night Market" 
                      className="input-base" 
                      onFocus={() => setShowPresets(true)}
                      onBlur={() => setTimeout(() => setShowPresets(false), 200)}
                    />
                    {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>}
                    
                    {/* Autocomplete Dropdown — dataset search + recent places */}
                    {showPresets && (autocompleteItems.length > 0) && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 overflow-hidden">
                        {nameValue.length < 1 && recentPlaces.length > 0 && (
                          <div className="px-3 pt-2.5 pb-1">
                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Recent Places</p>
                          </div>
                        )}
                        {nameValue.length >= 1 && datasetResults.length > 0 && (
                          <div className="px-3 pt-2.5 pb-1">
                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Taiwan Dataset</p>
                          </div>
                        )}
                        <div className="p-1 space-y-0.5 max-h-56 overflow-y-auto">
                          {autocompleteItems.map((place) => {
                            const isDuplicate = places.some(p => p.name.toLowerCase() === place.name.toLowerCase())
                            return (
                              <button
                                key={place.id}
                                type="button"
                                onClick={() => {
                                  // Map dataset category to form categories
                                  const catMap: Record<string, string> = {
                                    nature: 'attraction', museum: 'attraction', temple: 'attraction',
                                    photo_spot: 'attraction', transit: 'other', accommodation: 'hotel',
                                  }
                                  const mappedCat = (catMap[place.category] ?? place.category) as any
                                  const mappedPri = (place.priority === 'must_visit' ? 'must_visit' : place.priority === 'recommended' ? 'high' : 'medium') as any
                                  const address = getAddressString(place)
                                  setValue('name', place.name)
                                  setValue('address', address)
                                  setValue('category', mappedCat)
                                  setValue('priority', mappedPri)
                                  setValue('latitude', place.coordinates.lat)
                                  setValue('longitude', place.coordinates.lng)
                                  setValue('google_maps_url', `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name)}`)
                                  saveRecentPlace(place.id)
                                  setRecentPlaces(getRecentPlaces())
                                  setShowPresets(false)
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs rounded-lg flex items-center justify-between gap-2 transition-colors"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="text-base shrink-0">{getCategoryIcon(place.category)}</span>
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-800 dark:text-slate-200 truncate">{place.name}</div>
                                    <div className="text-[10px] text-slate-400 truncate">{place.district ? `${place.district} · ` : ''}{place.city}</div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isDuplicate && (
                                    <span className="text-[9px] bg-amber-500/10 text-amber-600 px-1.5 py-0.5 rounded font-bold">Already added</span>
                                  )}
                                  {place.priority === 'must_visit' && !isDuplicate && (
                                    <span className="text-[9px] text-amber-500">⭐</span>
                                  )}
                                  <span className="text-[9px] bg-blue-500/10 text-blue-500 px-2 py-0.5 rounded font-bold capitalize">
                                    {place.category.replace('_', ' ')}
                                  </span>
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                  <input type="hidden" {...register('latitude', { valueAsNumber: true })} />
                  <input type="hidden" {...register('longitude', { valueAsNumber: true })} />
                  <div>
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mb-1">Address</label>
                    <input {...register('address')} placeholder="e.g. No. 101, Jihe Rd, Shilin" className="input-base" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mb-1">Category *</label>
                      <select {...register('category')} className="input-base bg-[var(--glass-bg)] dark:bg-slate-900">
                        {CATEGORIES.filter(c => c.value !== 'all').map(c => (
                          <option key={c.value} value={c.value} className="bg-white dark:bg-slate-900">{c.emoji} {c.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mb-1">Priority *</label>
                      <select {...register('priority')} className="input-base bg-[var(--glass-bg)] dark:bg-slate-900">
                        {PRIORITIES.map(p => <option key={p.value} value={p.value} className="bg-white dark:bg-slate-900">{p.label}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mb-1">Assign to Day (1–6)</label>
                    <select {...register('assigned_day')} className="input-base bg-[var(--glass-bg)] dark:bg-slate-900">
                      <option value="" className="bg-white dark:bg-slate-900">Unassigned</option>
                      {[1,2,3,4,5,6].map(d => <option key={d} value={d} className="bg-white dark:bg-slate-900">Day {d} — Nov {20+d}, 2026</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mb-1">Google Maps URL</label>
                    <input {...register('google_maps_url')} placeholder="https://maps.app.goo.gl/..." className="input-base" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mb-1">Notes</label>
                    <textarea {...register('notes')} placeholder="Any notes about this place..." rows={3} className="input-base resize-none" />
                  </div>
                  <button type="submit" className="w-full py-3.5 rounded-xl bg-gradient-primary text-white font-semibold text-sm shadow-lg shadow-primary-500/30">
                    {editingPlace ? 'Save Changes' : 'Add Place'}
                  </button>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Google Maps Import Modal */}
      <AnimatePresence>
        {showImportModal && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" onClick={() => { setShowImportModal(false); setImportResults([]); setImportError(null) }} />
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 400, damping: 40 }} className="bottom-sheet">
              <div className="bottom-sheet-handle" />
              <div className="px-4 pb-6 max-h-[85dvh] overflow-y-auto">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-semibold text-gray-800 dark:text-white">Import from Google Maps</h2>
                  <button onClick={() => { setShowImportModal(false); setImportResults([]); setImportError(null) }} className="w-8 h-8 rounded-full bg-gray-100 dark:bg-white/5 flex items-center justify-center text-gray-500 dark:text-gray-400">
                    <X size={16} />
                  </button>
                </div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">Paste a Google Maps shared list URL to import places automatically.</p>
                <div className="flex gap-2 mb-4">
                  <input
                    value={importUrl}
                    onChange={(e) => setImportUrl(e.target.value)}
                    placeholder="https://maps.app.goo.gl/..."
                    className="flex-1 input-base"
                  />
                  <button
                    onClick={handleImport}
                    disabled={!importUrl || importLoading}
                    className="px-4 py-2.5 rounded-xl bg-primary-500 text-white text-sm font-medium disabled:opacity-50 flex items-center gap-2 shrink-0 animate-pulse"
                  >
                    {importLoading ? <Loader2 size={16} className="animate-spin" /> : 'Fetch'}
                  </button>
                </div>
                {importError && (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 text-amber-700 text-sm border border-amber-100 mb-4">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <p>{importError}</p>
                  </div>
                )}
                {importResults.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">Found {importResults.length} places — select which to import:</p>
                    {importResults.map((p, i) => (
                      <label key={i} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-white/5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedImports.has(i)}
                          onChange={(e) => {
                            const next = new Set(selectedImports)
                            e.target.checked ? next.add(i) : next.delete(i)
                            setSelectedImports(next)
                          }}
                          className="w-4 h-4 rounded accent-primary-500"
                        />
                        <div>
                          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{p.name}</p>
                          {p.address && <p className="text-xs text-gray-400 dark:text-gray-500">{p.address}</p>}
                        </div>
                      </label>
                    ))}
                    <button
                      onClick={handleConfirmImport}
                      disabled={selectedImports.size === 0}
                      className="w-full py-3.5 rounded-xl bg-gradient-primary text-white font-semibold text-sm shadow-lg shadow-primary-500/30 disabled:opacity-50 mt-2"
                    >
                      Import {selectedImports.size} Places
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {deletingPlace && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="fixed inset-x-6 top-1/2 -translate-y-1/2 z-50 bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-xl border border-[var(--glass-border)]">
              <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-500/10 flex items-center justify-center mx-auto mb-4">
                <Trash2 size={22} className="text-red-500" />
              </div>
              <h3 className="text-base font-semibold text-gray-800 dark:text-white text-center mb-1">Delete Place?</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 text-center mb-5">This action cannot be undone.</p>
              <div className="grid grid-cols-2 gap-3">
                <button onClick={() => setDeletingPlace(null)} className="py-3 rounded-xl bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 font-semibold text-sm">Cancel</button>
                <button onClick={() => handleDelete(deletingPlace)} className="py-3 rounded-xl bg-red-500 text-white font-semibold text-sm">Delete</button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
