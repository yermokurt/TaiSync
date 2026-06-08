'use client'

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { CheckSquare, Square, Plus, X, Trash2, Package, Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/client'
import { cn, getPackingCategoryColor } from '@/lib/utils'
import Avatar from '@/components/shared/Avatar'
import type { PackingItem, PackingCategory, Profile } from '@/lib/types'

const CATEGORIES: { value: PackingCategory; label: string; emoji: string }[] = [
  { value: 'documents', label: 'Documents', emoji: '📄' },
  { value: 'electronics', label: 'Electronics', emoji: '🔌' },
  { value: 'clothing', label: 'Clothing', emoji: '👕' },
  { value: 'medication', label: 'Medication', emoji: '💊' },
  { value: 'toiletries', label: 'Toiletries', emoji: '🧴' },
  { value: 'miscellaneous', label: 'Misc', emoji: '🎒' },
]

const DEFAULT_ITEMS: { title: string; category: PackingCategory }[] = [
  { title: 'Passport', category: 'documents' },
  { title: 'Visa / Entry Documents', category: 'documents' },
  { title: 'Travel Insurance', category: 'documents' },
  { title: 'Power Bank', category: 'electronics' },
  { title: 'Universal Adapter', category: 'electronics' },
  { title: 'Phone Charger', category: 'electronics' },
  { title: 'EasyCard (or load on arrival)', category: 'miscellaneous' },
  { title: 'Winter Jacket / Light Layer', category: 'clothing' },
  { title: 'Comfortable Walking Shoes', category: 'clothing' },
  { title: 'Medication', category: 'medication' },
  { title: 'Sunscreen', category: 'toiletries' },
  { title: 'Toothbrush & Toothpaste', category: 'toiletries' },
]

const schema = z.object({
  title: z.string().min(1, 'Item name required'),
  category: z.enum(['documents', 'electronics', 'clothing', 'medication', 'toiletries', 'miscellaneous']),
})
type FormValues = z.infer<typeof schema>

export default function PackingPage() {
  const [items, setItems] = useState<(PackingItem & { completed_by_profile?: Profile; added_by_profile?: Profile })[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [tripId, setTripId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [userProfile, setUserProfile] = useState<Profile | null>(null)
  const [activeCategory, setActiveCategory] = useState<PackingCategory | 'all'>('all')
  const [showAddModal, setShowAddModal] = useState(false)
  const [deletingItem, setDeletingItem] = useState<string | null>(null)
  const [isAddingDefaults, setIsAddingDefaults] = useState(false)
  const supabase = createClient()

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { category: 'miscellaneous' },
  })

  const fetchItems = useCallback(async (tid: string) => {
    const { data } = await supabase
      .from('packing_items')
      .select('*, completed_by_profile:profiles!packing_items_completed_by_fkey(*), added_by_profile:profiles!packing_items_added_by_fkey(*)')
      .eq('trip_id', tid)
      .order('category')
      .order('sort_order')
    setItems((data ?? []) as any[])
  }, [])

  useEffect(() => {
    let active = true
    let channel: any = null

    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!active || !user) return
      setUserId(user.id)

      const [profileResult, memberResult] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('trip_members').select('trip_id').eq('user_id', user.id).single(),
      ])

      if (!active) return
      setUserProfile(profileResult.data)
      if (!memberResult.data) return
      setTripId(memberResult.data.trip_id)
      await fetchItems(memberResult.data.trip_id)
      if (!active) return
      setIsLoading(false)

      // Subscribe
      channel = supabase
        .channel(`packing-realtime-${memberResult.data.trip_id}-${Math.random().toString(36).substring(7)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'packing_items', filter: `trip_id=eq.${memberResult.data.trip_id}` }, () => {
          fetchItems(memberResult.data.trip_id)
        })
        .subscribe()
    }
    init()

    return () => {
      active = false
      if (channel) {
        supabase.removeChannel(channel)
      }
    }
  }, [])

  const toggleItem = async (item: PackingItem) => {
    const now = new Date().toISOString()
    const update = item.completed
      ? { completed: false, completed_by: null, completed_at: null }
      : { completed: true, completed_by: userId, completed_at: now }
    await supabase.from('packing_items').update(update).eq('id', item.id)
    // Optimistic update
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, ...update, completed_by_profile: !item.completed ? userProfile : null } as any : i))
  }

  const onSubmit = async (data: FormValues) => {
    if (!tripId || !userId) return
    await supabase.from('packing_items').insert({
      trip_id: tripId,
      title: data.title,
      category: data.category,
      added_by: userId,
      sort_order: items.length,
    })
    reset({ category: 'miscellaneous' })
    setShowAddModal(false)
  }

  const handleDelete = async (id: string) => {
    await supabase.from('packing_items').delete().eq('id', id)
    setItems(prev => prev.filter(i => i.id !== id))
    setDeletingItem(null)
  }

  const addDefaultItems = async () => {
    if (!tripId || !userId || isAddingDefaults) return
    setIsAddingDefaults(true)
    const existing = new Set(items.map(i => i.title.toLowerCase()))
    const toAdd = DEFAULT_ITEMS.filter(i => !existing.has(i.title.toLowerCase()))
    if (toAdd.length > 0) {
      await supabase.from('packing_items').insert(
        toAdd.map((item, idx) => ({ ...item, trip_id: tripId, added_by: userId, sort_order: items.length + idx }))
      )
    }
    setIsAddingDefaults(false)
  }

  const filteredItems = activeCategory === 'all' ? items : items.filter(i => i.category === activeCategory)
  const completedCount = items.filter(i => i.completed).length
  const progress = items.length > 0 ? (completedCount / items.length) * 100 : 0

  return (
    <div className="min-h-dvh bg-[hsl(220,18%,96%)] pb-32">
      {/* Progress card */}
      <div className="px-4 pt-3 pb-2">
        <div className="bg-gradient-primary rounded-3xl p-5 text-white shadow-card relative overflow-hidden">
          <div className="absolute -top-8 -right-8 w-36 h-36 rounded-full bg-white/10" />
          <p className="text-white/70 text-xs font-medium mb-1">Packing Progress</p>
          <div className="flex items-end justify-between mb-3">
            <div>
              <p className="text-3xl font-black">{completedCount}<span className="text-white/60 text-xl font-medium">/{items.length}</span></p>
              <p className="text-white/70 text-xs mt-0.5">items packed</p>
            </div>
            <span className="text-3xl">{progress === 100 ? '🎉' : '🧳'}</span>
          </div>
          <div className="h-2 bg-white/20 rounded-full">
            <motion.div
              className="h-full bg-white/80 rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            />
          </div>
          <p className="text-white/50 text-xs mt-1">{Math.round(progress)}% complete</p>
        </div>
      </div>

      {/* Category filter + default button */}
      <div className="px-4 pb-2">
        <div className="flex gap-2 overflow-x-auto scrollbar-x pb-1">
          <button
            onClick={() => setActiveCategory('all')}
            className={cn('px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all', activeCategory === 'all' ? 'bg-primary-500 text-white' : 'bg-white text-gray-600 shadow-soft')}
          >
            All ({items.length})
          </button>
          {CATEGORIES.map(cat => (
            <button
              key={cat.value}
              onClick={() => setActiveCategory(cat.value)}
              className={cn('flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all',
                activeCategory === cat.value ? 'bg-primary-500 text-white' : 'bg-white text-gray-600 shadow-soft'
              )}
            >
              {cat.emoji} {cat.label} ({items.filter(i => i.category === cat.value).length})
            </button>
          ))}
        </div>

        {items.length === 0 && (
          <button
            onClick={addDefaultItems}
            disabled={isAddingDefaults}
            className="w-full mt-2 py-2.5 rounded-xl bg-white shadow-soft text-primary-500 text-sm font-medium flex items-center justify-center gap-2"
          >
            {isAddingDefaults ? <Loader2 size={14} className="animate-spin" /> : '✨'}
            Load suggested packing items
          </button>
        )}
      </div>

      {/* Items list */}
      <div className="px-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="text-primary-400 animate-spin" /></div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-center">
            <Package size={36} className="text-gray-200 mb-3" />
            <p className="text-gray-500 font-medium">No items yet</p>
            <p className="text-gray-400 text-sm mt-1">Add packing items for your Taiwan trip</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredItems.map((item, idx) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.03 }}
                className={cn('bg-white rounded-2xl shadow-soft p-3.5 flex items-center gap-3 transition-opacity', item.completed ? 'opacity-70' : '')}
              >
                <button onClick={() => toggleItem(item)} className="shrink-0">
                  {item.completed
                    ? <CheckSquare size={22} className="text-primary-500" />
                    : <Square size={22} className="text-gray-300" />
                  }
                </button>
                <div className="flex-1 min-w-0">
                  <p className={cn('text-sm font-medium', item.completed ? 'line-through text-gray-400' : 'text-gray-800')}>{item.title}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full font-medium', getPackingCategoryColor(item.category))}>
                      {CATEGORIES.find(c => c.value === item.category)?.emoji} {CATEGORIES.find(c => c.value === item.category)?.label}
                    </span>
                    {item.completed && item.completed_by_profile && (
                      <span className="text-[10px] text-gray-400">by {item.completed_by_profile.full_name?.split(' ')[0]}</span>
                    )}
                  </div>
                </div>
                <button onClick={() => setDeletingItem(item.id)} className="w-7 h-7 rounded-xl bg-gray-50 flex items-center justify-center text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors shrink-0">
                  <Trash2 size={13} />
                </button>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* FAB */}
      <button onClick={() => { reset({ category: 'miscellaneous' }); setShowAddModal(true) }} className="fab">
        <Plus size={26} />
      </button>

      {/* Add Modal */}
      <AnimatePresence>
        {showAddModal && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" onClick={() => setShowAddModal(false)} />
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 400, damping: 40 }} className="bottom-sheet fixed inset-x-0 bottom-0 z-50">
              <div className="bottom-sheet-handle" />
              <div className="px-4 pb-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-semibold text-gray-800">Add Packing Item</h2>
                  <button onClick={() => setShowAddModal(false)} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500"><X size={16} /></button>
                </div>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-gray-600 block mb-1">Item Name *</label>
                    <input {...register('title')} placeholder="e.g. Umbrella" className="input-base" autoFocus />
                    {errors.title && <p className="text-xs text-red-500 mt-1">{errors.title.message}</p>}
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-600 block mb-1">Category</label>
                    <select {...register('category')} className="input-base">
                      {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.emoji} {c.label}</option>)}
                    </select>
                  </div>
                  <button type="submit" className="w-full py-3.5 rounded-xl bg-gradient-primary text-white font-semibold text-sm shadow-lg shadow-primary-500/30">Add Item</button>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {deletingItem && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="fixed inset-x-6 top-1/2 -translate-y-1/2 z-50 bg-white rounded-3xl p-6 shadow-xl">
              <h3 className="text-base font-semibold text-center mb-1">Remove Item?</h3>
              <div className="grid grid-cols-2 gap-3 mt-4">
                <button onClick={() => setDeletingItem(null)} className="py-3 rounded-xl bg-gray-100 text-gray-700 font-medium text-sm">Cancel</button>
                <button onClick={() => handleDelete(deletingItem)} className="py-3 rounded-xl bg-red-500 text-white font-medium text-sm">Remove</button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
