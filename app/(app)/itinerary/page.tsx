'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { motion, AnimatePresence, Reorder } from 'framer-motion'
import { Plus, Clock, MapPin, GripVertical, Trash2, Edit2, X, Loader2, Timer, Sparkles, CalendarDays, Upload } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useItineraryStore } from '@/lib/stores/useItineraryStore'
import { usePlacesStore } from '@/lib/stores/usePlacesStore'
import { useUIStore } from '@/lib/stores/useUIStore'
import { createClient } from '@/lib/supabase/client'
import { cn, formatTime } from '@/lib/utils'
import type { ItineraryActivity } from '@/lib/types'
import { searchPlaces, getCategoryIcon, getAddressString } from '@/lib/taiwanPlacesUtils'
import type { TaiwanPlace } from '@/lib/taiwanPlaces'
import ItineraryImportSheet from '@/components/itinerary/ItineraryImportSheet'
import ItinerarySheetSelector from '@/components/itinerary/ItinerarySheetSelector'
import { dayNumberForDate, importBatchFingerprint, parseItineraryWorksheet, readItineraryWorkbook, toImportedActivities, type ItineraryWorkbook, type ParsedItineraryImport } from '@/lib/itinerary-import'
import { readTripContext } from '@/lib/offline/repository'

const DAY_LABELS = [
  { day: 1, date: 'Nov 21', label: 'Departure', emoji: '🛬' },
  { day: 2, date: 'Nov 22', label: 'Qingtiangang Grassland and Taipei City', emoji: '🗼' },
  { day: 3, date: 'Nov 23', label: 'North Coast Trip', emoji: '🏮' },
  { day: 4, date: 'Nov 24', label: 'Taichung Trip', emoji: '⛰️' },
  { day: 5, date: 'Nov 25', label: 'Keelung Trip', emoji: '🍜' },
  { day: 6, date: 'Nov 26', label: 'Departure', emoji: '🛫' },
]

const activitySchema = z.object({
  title: z.string().min(1, 'Title required'),
  description: z.string().optional(),
  start_time: z.string().optional(),
  duration_minutes: z.coerce.number().min(1).optional().or(z.literal('')),
  place_id: z.string().optional(),
})
type ActivityFormValues = z.infer<typeof activitySchema>

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
    },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 15 },
  show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 28 } },
}

const DAILY_SUGGESTIONS: Record<number, { title: string; description: string; start_time?: string; duration?: number; query?: string }[]> = {
  1: [
    { title: 'Airport MRT Express to Taipei Main', description: 'Take the Purple Express train from Taoyuan Airport Terminal 1/2 to Taipei Main Station (39 minutes).', start_time: '14:00', duration: 40, query: 'Taipei Main Station (MRT)' },
    { title: 'Hotel Check-in & Rest', description: 'Check-in to your hotel, unpack your bags, and rest before heading out.', start_time: '15:30', duration: 60, query: '' },
    { title: 'Ximending Walking Street & Dinner', description: 'Explore Ximending pedestrian area, get street food like Ay-Chung Flour-Rice Noodle, and buy an EasyCard.', start_time: '18:00', duration: 120, query: 'Ximending Walking Street' },
  ],
  2: [
    { title: 'Chiang Kai-shek Memorial Hall', description: 'Watch the changing of the guard ceremony (on the hour) and admire the blue-roofed monument.', start_time: '10:00', duration: 90, query: 'Chiang Kai-shek Memorial Hall' },
    { title: 'Taipei 101 Observatory', description: 'Take the fast elevator to the 89th floor for a panoramic bird\'s-eye view of Taipei.', start_time: '15:00', duration: 90, query: 'Taipei 101 Observatory' },
    { title: 'Shilin Night Market Tour', description: 'Try Hot Star large fried chicken, oyster omelets, and brown sugar bubble tea.', start_time: '18:30', duration: 180, query: 'Shilin Night Market' },
  ],
  3: [
    { title: 'Jiufen Old Street Day Trip', description: 'Walk through narrow lantern-lit alleys, try taro balls, and enjoy tea at A-Mei Tea House.', start_time: '10:00', duration: 240, query: 'Jiufen Old Street' },
    { title: 'Shifen Lantern Release', description: 'Write your wishes on a sky lantern and release it on the railway track at Shifen Old Street.', start_time: '15:00', duration: 90, query: 'Shifen Old Street' },
    { title: 'Keelung Miaokou Night Market', description: 'Indulge in Keelung\'s famous seafood, butter crabs, and nutritious sandwiches.', start_time: '18:00', duration: 120, query: 'Keelung Miaokou Night Market' },
  ],
  4: [
    { title: 'Beitou Hot Springs & Thermal Valley', description: 'Visit the Beitou Hot Spring Museum and see the steaming volcanic waters of Thermal Valley.', start_time: '10:00', duration: 120, query: 'Beitou Hot Springs' },
    { title: 'Yangmingshan National Park Scenic Hike', description: 'Walk through flower gardens, see sulfur fumaroles at Xiaoyoukeng, and hike historic trails.', start_time: '13:00', duration: 180, query: 'Yangmingshan National Park' },
    { title: 'Tamsui Fisherman\'s Wharf Sunset', description: 'Stroll along the Lover\'s Bridge, listen to street performers, and watch the sun set over the ocean.', start_time: '17:00', duration: 120, query: 'Tamsui Fisherman\'s Wharf' },
  ],
  5: [
    { title: 'Yongkang Street Food Tour', description: 'Enjoy green onion pancakes, shaved mango ice at Smoothie House, and local beef noodles.', start_time: '11:30', duration: 120, query: 'Yongkang Street' },
    { title: 'Din Tai Fung Lunch', description: 'Feast on world-famous Xiao Long Bao (soup dumplings) and pork chop fried rice.', start_time: '13:30', duration: 90, query: 'Din Tai Fung' },
    { title: 'Raohe Night Market & Ciyou Temple', description: 'Grab black pepper pork buns at the entrance, pork ribs soup, and browse the lively stalls.', start_time: '18:00', duration: 120, query: 'Raohe Night Market' },
  ],
  6: [
    { title: 'Souvenir Shopping at Chia Te Bakery', description: 'Buy award-winning pineapple cakes and sun cakes to bring home to friends and family.', start_time: '10:00', duration: 60, query: 'Chia Te Bakery' },
    { title: 'Airport MRT Express to Taoyuan Airport', description: 'Take the Express train from Taipei Main Station back to Taoyuan Airport for your flight.', start_time: '13:00', duration: 45, query: 'Taipei Main Station (MRT)' },
    { title: 'Flight Departure from Taoyuan Airport', description: 'Arrive at the airport 3 hours before departure, complete check-in, tax refunds, and board.', start_time: '16:00', duration: 180, query: '' },
  ],
}

export default function ItineraryPage() {
  const { days, isLoading, fetchItinerary, addActivity, updateActivity, deleteActivity, reorderActivities, importActivities, subscribeToChanges } = useItineraryStore()
  const { places, fetchPlaces, addPlace } = usePlacesStore()
  const isAddActivityOpen = useUIStore(s => s.isAddActivityOpen)
  const openAddActivity = useUIStore(s => s.openAddActivity)
  const closeAddActivity = useUIStore(s => s.closeAddActivity)

  const [tripId, setTripId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [selectedDay, setSelectedDay] = useState(1)
  const [isReordering, setIsReordering] = useState(false)
  const [editingActivity, setEditingActivity] = useState<string | null>(null)
  const [deletingActivity, setDeletingActivity] = useState<string | null>(null)
  const [localActivities, setLocalActivities] = useState<ItineraryActivity[]>([])

  const [placeSearchQuery, setPlaceSearchQuery] = useState('')
  const [showPlaceSuggestions, setShowPlaceSuggestions] = useState(false)
  const [selectedPreset, setSelectedPreset] = useState<TaiwanPlace | null>(null)
  const [parsedImport, setParsedImport] = useState<ParsedItineraryImport | null>(null)
  const [importWorkbook, setImportWorkbook] = useState<ItineraryWorkbook | null>(null)
  const [selectedWorksheetName, setSelectedWorksheetName] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [isImporting, setIsImporting] = useState(false)
  const importInputRef = useRef<HTMLInputElement>(null)

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<ActivityFormValues>({
    resolver: zodResolver(activitySchema) as any,
  })

  const filteredExistingPlaces = useMemo(() => {
    if (!placeSearchQuery) return places
    return places.filter(p => p.name.toLowerCase().includes(placeSearchQuery.toLowerCase()))
  }, [places, placeSearchQuery])

  const filteredPresets = useMemo(() => {
    if (!placeSearchQuery) return []
    return searchPlaces(placeSearchQuery, 5).filter(
      result => !places.some(ep => ep.name.toLowerCase() === result.name.toLowerCase())
    )
  }, [places, placeSearchQuery])

  // Clear or reset form when modal is opened for a new item
  useEffect(() => {
    if (isAddActivityOpen && !editingActivity) {
      reset({
        title: '',
        description: '',
        start_time: '',
        duration_minutes: '',
        place_id: '',
      })
      setPlaceSearchQuery('')
      setSelectedPreset(null)
    }
  }, [isAddActivityOpen, editingActivity])

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | null = null

    const init = async () => {
      const supabase = createClient()
      const { data: { user: verifiedUser } } = await supabase.auth.getUser()
      const { data: { session } } = await supabase.auth.getSession()
      const user = verifiedUser ?? session?.user
      if (!active || !user) return
      setUserId(user.id)
      const { data: member } = await supabase.from('trip_members').select('trip_id').eq('user_id', user.id).single()
      const cachedTripId = !member ? await readTripContext(user.id) : undefined
      const activeTripId = member?.trip_id ?? cachedTripId
      if (!active || !activeTripId) return
      setTripId(activeTripId)

      await Promise.all([fetchItinerary(activeTripId, user.id), fetchPlaces(activeTripId, user.id)])

      if (!active || !member) return
      unsubscribe = subscribeToChanges(activeTripId, user.id)
    }
    init()

    return () => {
      active = false
      if (unsubscribe) {
        unsubscribe()
      }
    }
  }, [])

  const currentDay = days.find(d => d.day_number === selectedDay)

  useEffect(() => {
    if (currentDay?.activities) {
      setLocalActivities([...currentDay.activities].sort((a, b) => a.sort_order - b.sort_order))
    } else {
      setLocalActivities([])
    }
  }, [currentDay])

  const onReorder = async (newActivities: ItineraryActivity[]) => {
    if (!isReordering) return
    setLocalActivities(newActivities)
    if (currentDay) {
      await reorderActivities(currentDay.id, newActivities, userId ?? undefined)
    }
  }

  const onSubmit = async (data: ActivityFormValues) => {
    if (!tripId || !userId || !currentDay) return
    let resolvedPlaceId = data.place_id || undefined

    if (selectedPreset) {
      // Create place row in DB first from TaiwanPlace dataset shape
      const catMap: Record<string, string> = {
        nature: 'attraction', museum: 'attraction', temple: 'attraction',
        photo_spot: 'attraction', transit: 'other', accommodation: 'hotel',
      }
      const mappedCat = catMap[selectedPreset.category] ?? selectedPreset.category
      const mappedPri = selectedPreset.priority === 'must_visit' ? 'must_visit'
        : selectedPreset.priority === 'recommended' ? 'high' : 'medium'
      const newPlace = await addPlace(tripId, userId, {
        name: selectedPreset.name,
        address: getAddressString(selectedPreset),
        latitude: selectedPreset.coordinates.lat,
        longitude: selectedPreset.coordinates.lng,
        category: mappedCat as any,
        priority: mappedPri as any,
        google_maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedPreset.name)}`,
      })
      if (newPlace) {
        resolvedPlaceId = newPlace.id
      }
    }

    const payload = {
      title: data.title,
      description: data.description,
      start_time: data.start_time,
      duration_minutes: data.duration_minutes ? Number(data.duration_minutes) : undefined,
      place_id: resolvedPlaceId,
      day_id: currentDay.id,
    }
    if (editingActivity) {
      await updateActivity(editingActivity, payload, userId)
    } else {
      await addActivity(tripId, userId, payload)
    }
    reset()
    setSelectedPreset(null)
    setPlaceSearchQuery('')
    closeAddActivity()
    setEditingActivity(null)
  }

  const handleEdit = (activity: ItineraryActivity) => {
    setValue('title', activity.title)
    setValue('description', activity.description ?? '')
    setValue('start_time', activity.start_time ?? '')
    setValue('duration_minutes', activity.duration_minutes ?? '')
    setValue('place_id', activity.place_id ?? '')
    setPlaceSearchQuery(activity.place?.name ?? '')
    setSelectedPreset(null)
    setEditingActivity(activity.id)
    openAddActivity()
  }

  const handleSelectSuggestion = (sug: typeof DAILY_SUGGESTIONS[1][0]) => {
    reset({
      title: sug.title,
      description: sug.description,
      start_time: sug.start_time ?? '',
      duration_minutes: sug.duration ?? '',
      place_id: '',
    })
    setPlaceSearchQuery(sug.query ?? '')
    if (sug.query) {
      const datasetResults = searchPlaces(sug.query, 1)
      const preset = datasetResults.find(p => p.name.toLowerCase() === sug.query!.toLowerCase())
      if (preset) {
        setSelectedPreset(preset)
      } else {
        const ep = places.find(p => p.name.toLowerCase() === sug.query!.toLowerCase())
        if (ep) {
          setValue('place_id', ep.id)
        }
      }
    } else {
      setSelectedPreset(null)
    }
    setEditingActivity(null)
    openAddActivity()
  }

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImportError(null)
    const workbook = await readItineraryWorkbook(file)
    if ('error' in workbook) { setImportError(workbook.error); return }
    setImportWorkbook(workbook)
    const firstSheet = workbook.sheets[0]
    if (workbook.sheets.length === 1 && firstSheet) {
      selectImportWorksheet(workbook, firstSheet.name)
    }
  }

  const selectImportWorksheet = (workbook: ItineraryWorkbook, worksheetName: string): string | undefined => {
    const parsed = parseItineraryWorksheet(workbook, worksheetName)
    if (parsed.error) return parsed.error
    const detectedDay = dayNumberForDate(parsed.detectedDate)
    setSelectedDay(detectedDay ?? selectedDay)
    const existing = detectedDay ? days.find((day) => day.day_number === detectedDay)?.activities ?? [] : currentDay?.activities ?? []
    const rows = parsed.rows.map((row) => {
      const duplicate = existing.some((activity) => activity.title.trim().toLowerCase() === row.title.trim().toLowerCase() && activity.start_time === row.startTime)
      return duplicate ? { ...row, warnings: [...row.warnings, 'Possible duplicate' as const] } : row
    })
    setSelectedWorksheetName(worksheetName)
    setParsedImport({ ...parsed, rows })
    return undefined
  }

  const closeImport = () => {
    setParsedImport(null)
    setImportWorkbook(null)
    setSelectedWorksheetName(null)
  }

  const confirmImport = async (rows: NonNullable<ParsedItineraryImport['rows']>, dayNumber: number, behavior: 'add' | 'replace') => {
    if (!tripId || !userId) return
    const targetDay = days.find((day) => day.day_number === dayNumber)
    if (!targetDay) { setImportError('This trip day is not available yet.'); return }
    setIsImporting(true)
    const activities = toImportedActivities(rows).map((activity, index) => ({
      ...activity,
      place_id: rows[index].locationName ? places.find((place) => place.name.trim().toLowerCase() === rows[index].locationName!.trim().toLowerCase())?.id ?? null : null,
    }))
    const applied = await importActivities(tripId, userId, targetDay.id, activities, behavior, importBatchFingerprint(parsedImport?.worksheetName ?? 'itinerary', dayNumber, rows))
    setIsImporting(false)
    if (applied) { setSelectedDay(dayNumber); closeImport() }
  }


  return (
    <div className="min-h-dvh pb-32">
      {/* Day selector - sticky glass layout */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] lg:top-0 z-20 backdrop-blur-md bg-transparent py-4 border-b border-white/5">
        <div className="max-w-4xl mx-auto overflow-x-auto scrollbar-x px-4">
          <div className="flex gap-2.5 pb-1 justify-start md:justify-center min-w-max">
            {DAY_LABELS.map((d) => {
              const day = days.find(dd => dd.day_number === d.day)
              const count = day?.activities?.length ?? 0
              const isSelected = selectedDay === d.day
              return (
                <button
                  key={d.day}
                  onClick={() => { setSelectedDay(d.day); setIsReordering(false) }}
                  className={cn(
                    'flex flex-col items-start gap-1 px-4 py-3 rounded-2xl shrink-0 transition-all duration-300 relative border overflow-hidden min-w-[105px]',
                    isSelected
                      ? 'bg-gradient-to-br from-blue-500/25 to-cyan-500/25 border-blue-500/40 text-white shadow-[0_8px_30px_rgb(59,130,246,0.15)] backdrop-blur-md'
                      : 'glass-card border-transparent text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  )}
                >
                  {/* Active gradient background accent */}
                  {isSelected && (
                    <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-cyan-500/10 -z-10" />
                  )}
                  <div className="flex justify-between items-center w-full">
                    <span className={cn('text-[10px] font-semibold tracking-wider uppercase', isSelected ? 'text-blue-400' : 'text-slate-500')}>{d.date}</span>
                    <span className="text-sm">{d.emoji}</span>
                  </div>
                  <span className={cn('text-sm font-bold', isSelected ? 'text-white' : 'text-slate-800 dark:text-slate-100')}>Day {d.day}</span>

                  {count > 0 && (
                    <span className={cn(
                      'text-[9px] font-medium px-2 py-0.5 rounded-full mt-1',
                      isSelected ? 'bg-blue-500/35 text-blue-200 border border-blue-400/20' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    )}>
                      {count} {count === 1 ? 'stop' : 'stops'}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Main timeline workspace */}
      <div className="max-w-4xl mx-auto px-4 pt-6">
        {/* Day Header details */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-2xl">{DAY_LABELS[selectedDay - 1]?.emoji}</span>
              <h2 className="text-2xl font-black bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
                Day {selectedDay} — {DAY_LABELS[selectedDay - 1]?.label}
              </h2>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {localActivities.length === 0
                ? 'No activities planned yet'
                : isReordering
                  ? `${localActivities.length} adventure stops planned · Drag to rearrange`
                  : `${localActivities.length} adventure stops planned · Locked until you edit order`}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto">
            <input ref={importInputRef} onChange={handleImportFile} type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" className="hidden" />
            {localActivities.length > 0 && (
              <button
                onClick={() => setIsReordering((editing) => !editing)}
                aria-pressed={isReordering}
                className={cn(
                  'flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-semibold transition-colors',
                  isReordering
                    ? 'bg-blue-500 text-white border-blue-400 shadow-sm shadow-blue-500/20'
                    : 'bg-slate-500/10 hover:bg-slate-500/20 border-slate-400/20 text-slate-300'
                )}
              >
                <Edit2 size={14} /> {isReordering ? 'Done' : 'Edit order'}
              </button>
            )}
            <button onClick={() => importInputRef.current?.click()} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-300 text-xs font-semibold transition-colors"><Upload size={14} /> Import itinerary</button>
            {localActivities.length > 0 && <button onClick={() => { reset(); setEditingActivity(null); openAddActivity() }} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 text-blue-400 text-xs font-semibold transition-colors"><Plus size={14} /> Add stop</button>}
          </div>
        </div>

        {/* Timeline Activities */}
        {isLoading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 size={28} className="text-blue-500 animate-spin" />
          </div>
        ) : localActivities.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center py-12 px-6 text-center glass-card relative overflow-hidden"
          >
            {/* Background soft glow */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />

            <div className="w-16 h-16 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mb-5">
              <CalendarDays size={28} className="text-blue-400" />
            </div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-1">Plan your perfect Taiwan day</h3>
            <p className="text-slate-500 dark:text-slate-400 text-sm max-w-sm mb-6 leading-relaxed">
              Explore night markets, historic streets, or scenic routes. Add stops to your Day {selectedDay} schedule.
            </p>
            <button
              onClick={() => { reset(); setEditingActivity(null); openAddActivity() }}
              className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white text-sm font-semibold shadow-lg shadow-blue-500/25 hover:shadow-blue-500/35 transition-all active:scale-[0.98] mb-8"
            >
              <Plus size={16} /> Create Custom Activity
            </button>

            {/* Suggestions list */}
            <div className="w-full max-w-md text-left space-y-3 mt-4 relative z-10">
              <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider select-none mb-1">Suggested for Day {selectedDay}</p>
              {DAILY_SUGGESTIONS[selectedDay]?.map(sug => (
                <div key={sug.title} className="p-3.5 rounded-2xl glass-card bg-slate-500/5 hover:bg-slate-500/10 border-transparent hover:border-blue-500/15 flex gap-3 items-center justify-between transition-all">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {sug.start_time && <span className="text-[9px] bg-blue-500/10 text-blue-500 dark:text-blue-400 px-1.5 py-0.5 rounded font-bold shrink-0">{sug.start_time}</span>}
                      <h4 className="text-xs font-bold text-slate-800 dark:text-white truncate">{sug.title}</h4>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-1 leading-normal font-medium">{sug.description}</p>
                  </div>
                  <button
                    onClick={() => handleSelectSuggestion(sug)}
                    className="w-8 h-8 rounded-xl bg-blue-500/10 hover:bg-blue-500 text-blue-500 hover:text-white flex items-center justify-center shrink-0 transition-all active:scale-90"
                    title="Choose preset activity"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              ))}
            </div>
          </motion.div>
        ) : (
          <div className="relative">
            {/* Vertical connecting line */}
            <div className="absolute left-6 md:left-28 top-6 bottom-6 w-0.5 bg-gradient-to-b from-blue-500/40 via-cyan-500/30 to-slate-500/10 rounded-full" />

            <Reorder.Group
              axis="y"
              values={localActivities}
              onReorder={onReorder}
              className="space-y-4"
            >
              {localActivities.map((activity, idx) => {
                const startTime = activity.start_time ? formatTime(activity.start_time) : null;
                return (
                  <Reorder.Item key={activity.id} value={activity} dragListener={isReordering}>
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.05, type: 'spring', stiffness: 300, damping: 30 }}
                      className="flex gap-4 md:gap-6 items-start relative group"
                    >
                      {/* Left Sidebar Time indicator (desktop-only layout structure) */}
                      <div className="hidden md:flex flex-col items-end w-16 pt-3 select-none">
                        {startTime ? (
                          <>
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{startTime}</span>
                            {activity.duration_minutes && (
                              <span className="text-[10px] text-slate-500 font-normal mt-0.5">{activity.duration_minutes} min</span>
                            )}
                          </>
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Anytime</span>
                        )}
                      </div>

                      {/* Glowing Timeline Node */}
                      <div className="relative z-10 flex items-center justify-center w-12 h-12 rounded-full glass-card border-blue-500/20 shrink-0 shadow-[0_0_12px_rgba(59,130,246,0.1)] group-hover:scale-105 transition-transform duration-300">
                        {startTime ? (
                          <Clock size={16} className="text-blue-400" />
                        ) : (
                          <Sparkles size={16} className="text-cyan-400" />
                        )}
                        {/* Little pulsing indicator on active/first stop */}
                        {idx === 0 && (
                          <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
                          </span>
                        )}
                      </div>

                      {/* The Main Card */}
                      <div className="flex-1 glass-card border-white/5 dark:border-white/10 hover:border-blue-500/20 p-4.5 flex gap-3.5 shadow-sm hover:shadow-md transition-all">
                        {/* Drag handle */}
                        <div className={cn(
                          'flex flex-col items-center justify-center shrink-0 transition-colors',
                          isReordering ? 'text-slate-300' : 'text-slate-600'
                        )}>
                          <GripVertical size={18} className={isReordering ? 'cursor-grab active:cursor-grabbing' : 'cursor-not-allowed'} />
                        </div>

                        {/* Card Content details */}
                        <div className="flex-1 min-w-0">
                          {/* Mobile-only time badges */}
                          <div className="flex md:hidden items-center gap-2 mb-1.5 flex-wrap">
                            {startTime ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/10">
                                {startTime} {activity.duration_minutes && `· ${activity.duration_minutes}m`}
                              </span>
                            ) : (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                Anytime
                              </span>
                            )}
                          </div>

                          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm leading-snug">{activity.title}</h3>

                          {activity.place && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1.5 font-medium">
                              <MapPin size={12} className="text-red-400 shrink-0" /> {activity.place.name}
                            </p>
                          )}
                          {activity.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 bg-black/10 dark:bg-black/20 rounded-xl p-2.5 leading-relaxed italic border border-white/5">
                              {activity.description}
                            </p>
                          )}
                        </div>

                        {/* Hover visible Actions */}
                        <div className="flex flex-col gap-1.5 shrink-0 self-start">
                          <button
                            onClick={() => handleEdit(activity)}
                            className="w-8 h-8 rounded-xl bg-slate-500/5 hover:bg-blue-500/15 border border-transparent hover:border-blue-500/20 flex items-center justify-center text-slate-400 hover:text-blue-400 transition-all"
                            title="Edit activity"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            onClick={() => setDeletingActivity(activity.id)}
                            className="w-8 h-8 rounded-xl bg-slate-500/5 hover:bg-rose-500/15 border border-transparent hover:border-rose-500/20 flex items-center justify-center text-slate-400 hover:text-rose-400 transition-all"
                            title="Delete activity"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  </Reorder.Item>
                )
              })}
            </Reorder.Group>
          </div>
        )}
      </div>

      {/* Bottom Sheet Modal Form */}
      <AnimatePresence>
        {isAddActivityOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
              onClick={() => { closeAddActivity(); reset(); setEditingActivity(null) }}
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              drag="y"
              dragListener={false}
              dragConstraints={{ top: 0 }}
              dragElastic={{ top: 0, bottom: 0.4 }}
              onDragEnd={(_e, info) => {
                if (info.offset.y > 80) { closeAddActivity(); reset(); setEditingActivity(null) }
              }}
              transition={{ type: 'spring', stiffness: 350, damping: 38 }}
              className="bottom-sheet glass-panel"
            >
              {/* Drag handle — only this triggers drag */}
              <motion.div
                dragListener={true}
                className="bottom-sheet-handle cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  // Propagate drag to parent via motion internals
                  const parent = e.currentTarget.closest('[data-framer-component-type]') as HTMLElement | null
                  parent?.dispatchEvent(new PointerEvent('pointerdown', e.nativeEvent))
                }}
              />
              <div className="px-5 pb-8 max-h-[85dvh] overflow-y-auto">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="text-lg font-black text-slate-800 dark:text-white">
                    {editingActivity ? 'Edit Activity Stop' : `Add to Day ${selectedDay}`}
                  </h2>
                  <button
                    onClick={() => { closeAddActivity(); reset(); setEditingActivity(null) }}
                    className="w-9 h-9 rounded-full bg-slate-500/10 hover:bg-slate-500/20 flex items-center justify-center text-slate-400 transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Activity Title *</label>
                    <input {...register('title')} placeholder="e.g. Hike Elephant Mountain" className="input-base" />
                    {errors.title && <p className="text-xs text-rose-500 mt-1 font-medium">{errors.title.message}</p>}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Start Time</label>
                      <input {...register('start_time')} type="time" className="input-base" />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Duration (min)</label>
                      <input {...register('duration_minutes')} type="number" placeholder="60" className="input-base" />
                    </div>
                  </div>
                  <div className="relative">
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Link to Place</label>
                    <div className="relative">
                      <input
                        value={placeSearchQuery}
                        onChange={(e) => {
                          setPlaceSearchQuery(e.target.value)
                          setSelectedPreset(null)
                          setValue('place_id', '')
                        }}
                        onFocus={() => setShowPlaceSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowPlaceSuggestions(false), 200)}
                        placeholder="Search existing places or Taiwan presets..."
                        className="input-base pr-8"
                      />
                      {placeSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlaceSearchQuery('')
                            setSelectedPreset(null)
                            setValue('place_id', '')
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                    <input type="hidden" {...register('place_id')} />

                    {/* Suggestions Dropdown */}
                    {showPlaceSuggestions && (filteredExistingPlaces.length > 0 || filteredPresets.length > 0) && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg z-50 max-h-60 overflow-y-auto p-1 space-y-1">
                        {filteredExistingPlaces.length > 0 && (
                          <div>
                            <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 px-3 py-1 uppercase tracking-wider">Existing Places</div>
                            {filteredExistingPlaces.map(p => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  setValue('place_id', p.id)
                                  setPlaceSearchQuery(p.name)
                                  setSelectedPreset(null)
                                  setShowPlaceSuggestions(false)
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 rounded-lg flex justify-between items-center"
                              >
                                <span className="truncate">📍 {p.name}</span>
                                <span className="text-[9px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-400 shrink-0 ml-2">Added</span>
                              </button>
                            ))}
                          </div>
                        )}
                        {filteredPresets.length > 0 && (
                          <div className="border-t border-slate-100 dark:border-slate-800/50 mt-1 pt-1">
                            <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 px-3 py-1 uppercase tracking-wider">Taiwan Dataset (Offline)</div>
                            {filteredPresets.map(place => (
                              <button
                                key={place.id}
                                type="button"
                                onClick={() => {
                                  setSelectedPreset(place)
                                  setValue('place_id', '')
                                  setPlaceSearchQuery(place.name)
                                  if (!watch('title')) {
                                    setValue('title', place.name)
                                  }
                                  if (place.estimatedVisitMinutes) {
                                    setValue('duration_minutes', place.estimatedVisitMinutes as any)
                                  }
                                  setShowPlaceSuggestions(false)
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 rounded-lg flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="text-base shrink-0">{getCategoryIcon(place.category)}</span>
                                  <div className="min-w-0">
                                    <div className="font-bold truncate">{place.name}</div>
                                    <div className="text-[9px] text-slate-400 dark:text-slate-500 truncate">
                                      {place.district ? `${place.district} · ` : ''}{place.city}
                                      {place.estimatedVisitMinutes ? ` · ~${place.estimatedVisitMinutes}min` : ''}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-[9px] bg-blue-500/10 text-blue-500 px-2 py-0.5 rounded font-bold capitalize shrink-0">
                                  {place.category.replace('_', ' ')}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Notes</label>
                    <textarea {...register('description')} placeholder="Any notes (e.g. entry fees, packing requirements)..." rows={3} className="input-base resize-none" />
                  </div>
                  <button type="submit" className="w-full py-4 rounded-2xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25 hover:shadow-blue-500/35 transition-all">
                    {editingActivity ? 'Save Changes' : 'Add Stop'}
                  </button>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deletingActivity && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: '-40%' }}
              animate={{ opacity: 1, scale: 1, y: '-50%' }}
              exit={{ opacity: 0, scale: 0.95, y: '-40%' }}
              className="fixed left-6 right-6 md:left-1/2 top-1/2 md:-translate-x-1/2 z-50 md:w-[400px] glass-panel border border-rose-500/20 rounded-3xl p-6 shadow-xl"
            >
              <h3 className="text-lg font-bold text-slate-800 dark:text-white text-center mb-1">Delete Stop?</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center mb-6">This will remove this activity from your itinerary.</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setDeletingActivity(null)}
                  className="py-3 rounded-2xl bg-slate-500/10 hover:bg-slate-500/20 text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => { void deleteActivity(deletingActivity, userId ?? undefined); setDeletingActivity(null) }}
                  className="py-3 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-semibold text-xs shadow-lg shadow-rose-500/20 transition-all"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      {importError && <div className="fixed z-[65] bottom-24 left-4 right-4 lg:left-auto lg:right-6 lg:w-96 rounded-2xl border border-rose-400/25 bg-slate-950/95 p-4 shadow-xl text-xs text-rose-100 flex justify-between gap-3"><span>{importError}</span><button onClick={() => setImportError(null)}><X size={15} /></button></div>}
      {importWorkbook && !parsedImport && <ItinerarySheetSelector workbook={importWorkbook} initialSheetName={selectedWorksheetName ?? undefined} onCancel={closeImport} onContinue={(worksheetName) => selectImportWorksheet(importWorkbook, worksheetName)} />}
      {parsedImport && <ItineraryImportSheet key={`${parsedImport.worksheetName}:${parsedImport.rows.map((row) => row.id).join(':')}`} parsed={parsedImport} initialDay={dayNumberForDate(parsedImport.detectedDate) ?? selectedDay} existingCounts={Object.fromEntries(days.map((day) => [day.day_number, day.activities?.length ?? 0]))} isImporting={isImporting} onClose={closeImport} onChangeSheet={importWorkbook && importWorkbook.sheets.length > 1 ? () => setParsedImport(null) : undefined} onConfirm={confirmImport} />}
    </div>
  )
}
