'use client'

import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, X, Pin, Trash2, Edit2, StickyNote, Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useUIStore } from '@/lib/stores/useUIStore'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import type { Note, NoteType } from '@/lib/types'

const TABS: { value: NoteType; label: string; emoji: string }[] = [
  { value: 'general', label: 'General', emoji: '📝' },
  { value: 'day', label: 'By Day', emoji: '📅' },
  { value: 'place', label: 'By Place', emoji: '📍' },
]

const noteSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  content: z.string().optional(),
  type: z.enum(['general', 'day', 'place']),
  day_number: z.coerce.number().min(1).max(6).optional().or(z.literal('')),
  pinned: z.boolean().optional(),
})
type NoteFormValues = z.infer<typeof noteSchema>

const NOTE_PRESETS: Record<NoteType, { title: string; content: string; day_number?: number }[]> = {
  general: [
    { title: '💡 EasyCard Top-up & Refund Info', content: 'EasyCards can be topped up at any convenience store (7-Eleven, FamilyMart) or MRT station using cash only. Upon leaving Taiwan, you can refund the remaining balance at any MRT service desk for a NT$20 processing fee.' },
    { title: '📱 Chunghwa Telecom Airport eSIM/SIM', content: 'Pick up Chunghwa Telecom SIM cards or eSIMs at Taoyuan Airport Terminal 1 or 2. They offer unlimited 4G/5G data packages for 3, 5, 7, or 10 days which are extremely affordable and stable.' },
  ],
  day: [
    { title: '🚌 Jiufen Bus Route 965 Guide', content: 'To reach Jiufen from Taipei, take Bus 965 from Ximen MRT Station Exit 2 or Fuzhong MRT Station. The bus fare is NT$90 each way, accepts EasyCard, and takes around 70-80 minutes.', day_number: 3 },
    { title: '🚡 Maokong Gondola Cabin Reservation', content: 'For Day 4 (Nature Scenic), reserve the "Eyes of Maokong Gondola" (crystal glass bottom cabin) online in advance via the Taipei Metro website to skip the long ticket queues. Closed on Mondays.', day_number: 4 },
  ],
  place: [
    { title: '🎟️ Taipei 101 Observatory Booking Tips', content: 'Purchase observatory tickets on Klook or KKday 1-2 days in advance. The elevator takes you to the 89th floor in 37 seconds. Try to book around 4:30 PM to catch both daylight, sunset, and night views.' },
    { title: '🥟 Din Tai Fung Queue Monitoring App', content: 'Download the Din Tai Fung queue status app or check online. The Taipei 101 and Xinyi A4 branches have the longest waits (60-120 mins). Go at 11:00 AM or 3:00 PM for the shortest queues.' },
  ]
}

export default function NotesPage() {
  const [notes, setNotes] = useState<Note[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [tripId, setTripId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<NoteType>('general')
  const isAddNoteOpen = useUIStore(s => s.isAddNoteOpen)
  const openAddNote = useUIStore(s => s.openAddNote)
  const closeAddNote = useUIStore(s => s.closeAddNote)
  const [editingNote, setEditingNote] = useState<string | null>(null)
  const [deletingNote, setDeletingNote] = useState<string | null>(null)
  const supabase = createClient()

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<NoteFormValues>({
    resolver: zodResolver(noteSchema) as any,
    defaultValues: { type: 'general', pinned: false },
  })
  const watchedType = watch('type')

  // Clear or reset form when modal is opened for a new item
  useEffect(() => {
    if (isAddNoteOpen && !editingNote) {
      reset({
        type: activeTab,
        title: '',
        content: '',
        day_number: '',
        pinned: false,
      })
    }
  }, [isAddNoteOpen, editingNote])

  useEffect(() => {
    let active = true
    let channel: any = null

    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!active || !user) return
      setUserId(user.id)
      const { data: member } = await supabase.from('trip_members').select('trip_id').eq('user_id', user.id).single()
      if (!active || !member) return
      setTripId(member.trip_id)

      const { data } = await supabase
        .from('notes')
        .select('*, added_by_profile:profiles!notes_added_by_fkey(*)')
        .eq('trip_id', member.trip_id)
        .order('pinned', { ascending: false })
        .order('created_at', { ascending: false })

      if (!active) return
      setNotes(data ?? [])
      setIsLoading(false)

      // Subscribe
      channel = supabase
        .channel(`notes-realtime-${member.trip_id}-${Math.random().toString(36).substring(7)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'notes', filter: `trip_id=eq.${member.trip_id}` }, async () => {
          const { data: fresh } = await supabase
            .from('notes')
            .select('*, added_by_profile:profiles!notes_added_by_fkey(*)')
            .eq('trip_id', member.trip_id)
            .order('pinned', { ascending: false })
            .order('created_at', { ascending: false })
          if (!active) return
          setNotes(fresh ?? [])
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

  const filteredNotes = useMemo(() => notes.filter(n => n.type === activeTab), [notes, activeTab])

  const onSubmit = async (data: NoteFormValues) => {
    if (!tripId || !userId) return
    const payload = {
      trip_id: tripId,
      type: data.type,
      title: data.title,
      content: data.content || null,
      day_number: data.day_number ? Number(data.day_number) : null,
      pinned: data.pinned ?? false,
      last_edited_by: userId,
    }
    if (editingNote) {
      await supabase.from('notes').update(payload).eq('id', editingNote)
    } else {
      await supabase.from('notes').insert({ ...payload, added_by: userId })
    }
    reset()
    closeAddNote()
    setEditingNote(null)
  }

  const handleEdit = (note: Note) => {
    setValue('title', note.title)
    setValue('content', note.content ?? '')
    setValue('type', note.type)
    setValue('day_number', note.day_number ?? '')
    setValue('pinned', note.pinned)
    setEditingNote(note.id)
    openAddNote()
  }

  const handleSelectSuggestion = (sug: typeof NOTE_PRESETS['general'][0]) => {
    reset({
      type: activeTab,
      title: sug.title,
      content: sug.content,
      day_number: sug.day_number ?? '',
      pinned: false,
    })
    setEditingNote(null)
    openAddNote()
  }


  const togglePin = async (note: Note) => {
    await supabase.from('notes').update({ pinned: !note.pinned }).eq('id', note.id)
  }

  const handleDelete = async (id: string) => {
    await supabase.from('notes').delete().eq('id', id)
    setDeletingNote(null)
  }

  const tabColors: Record<NoteType, string> = {
    general: 'bg-amber-400',
    day: 'bg-primary-400',
    place: 'bg-rose-400',
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-base)] pb-32">
      {/* Tabs */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 bg-[var(--bg-base)]/85 backdrop-blur-md px-4 pt-3 pb-2 select-none">
        <div className="flex glass-card p-1 shadow-md max-w-md border-transparent bg-slate-500/5">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              onClick={() => setActiveTab(tab.value)}
              className={cn(
                'flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all duration-300',
                activeTab === tab.value 
                  ? 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-md' 
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              )}
            >
              <span>{tab.emoji}</span> {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-2">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="text-primary animate-spin" />
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-center select-none max-w-md mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-[var(--glass-bg)] border border-[var(--glass-border)] flex items-center justify-center mb-4">
              <StickyNote size={28} className="text-amber-400" />
            </div>
            <p className="text-gray-800 dark:text-white font-bold text-base">No {activeTab} notes yet</p>
            <p className="text-gray-500 dark:text-gray-400 text-xs mt-1 max-w-xs mx-auto font-semibold leading-relaxed">Start adding shared notes for your trip</p>
            
            {/* Quick add suggestions */}
            <div className="w-full mt-8 space-y-3.5 text-left">
              <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Suggested Taiwan Reference Notes</p>
              {NOTE_PRESETS[activeTab]?.map(sug => (
                <div key={sug.title} className="p-4 rounded-2xl glass-card bg-slate-500/5 hover:bg-slate-500/10 border-transparent hover:border-blue-500/15 flex flex-col gap-2 transition-all">
                  <div className="flex justify-between items-center w-full">
                    <h4 className="text-xs font-bold text-slate-800 dark:text-white truncate pr-2">{sug.title}</h4>
                    <button
                      onClick={() => handleSelectSuggestion(sug)}
                      className="px-2.5 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500 text-blue-500 dark:text-blue-400 hover:text-white text-[10px] font-bold shrink-0 transition-all active:scale-95"
                    >
                      + Quick Add
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed font-medium line-clamp-2">{sug.content}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotes.map((note, idx) => (
              <motion.div
                key={note.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="glass-card border-white/5 dark:border-white/10 hover:border-blue-500/20 p-4"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={cn('w-1 rounded-full shrink-0 mt-1', tabColors[note.type])}
                    style={{ height: '100%', minHeight: '40px' }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          {note.pinned && <Pin size={12} className="text-amber-500 shrink-0" />}
                          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm leading-snug">{note.title}</h3>
                        </div>
                        {note.day_number && (
                          <span className="text-xs text-primary font-semibold">Day {note.day_number}</span>
                        )}
                        {note.content && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 bg-black/5 dark:bg-white/5 p-2.5 rounded-xl border border-white/5 whitespace-pre-wrap leading-relaxed">
                            {note.content}
                          </p>
                        )}
                        <p className="text-[10px] text-gray-400 mt-2.5 font-semibold">
                          {note.added_by_profile?.full_name?.split(' ')[0] ?? 'Someone'} · {new Date(note.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        </p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button
                          onClick={() => togglePin(note)}
                          className={cn(
                            'w-7 h-7 rounded-lg flex items-center justify-center transition-colors',
                            note.pinned ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' : 'bg-black/5 dark:bg-white/5 text-gray-400'
                          )}
                        >
                          <Pin size={12} />
                        </button>
                        <button
                          onClick={() => handleEdit(note)}
                          className="w-7 h-7 rounded-lg bg-black/5 dark:bg-white/5 flex items-center justify-center text-gray-400 hover:text-primary transition-colors"
                        >
                          <Edit2 size={12} />
                        </button>
                        <button
                          onClick={() => setDeletingNote(note.id)}
                          className="w-7 h-7 rounded-lg bg-black/5 dark:bg-white/5 flex items-center justify-center text-gray-400 hover:text-red-500 transition-colors"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      <AnimatePresence>
        {isAddNoteOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
              onClick={() => { closeAddNote(); reset(); setEditingNote(null) }}
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 400, damping: 40 }}
              className="bottom-sheet glass-panel"
            >
              <div className="bottom-sheet-handle" />
              <div className="px-4 pb-6 max-h-[85dvh] overflow-y-auto">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-semibold text-gray-800 dark:text-white">
                    {editingNote ? 'Edit Note' : 'New Note'}
                  </h2>
                  <button
                    onClick={() => { closeAddNote(); reset(); setEditingNote(null) }}
                    className="w-8 h-8 rounded-full bg-slate-500/10 hover:bg-slate-500/20 flex items-center justify-center text-slate-400 transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
                  <div>
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mb-1">Note Type</label>
                    <select {...register('type')} className="input-base bg-[var(--glass-bg)] dark:bg-slate-900">
                      {TABS.map(t => (
                        <option key={t.value} value={t.value} className="bg-white dark:bg-slate-900">{t.emoji} {t.label}</option>
                      ))}
                    </select>
                  </div>
                  {watchedType === 'day' && (
                    <div>
                      <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mb-1">Day Number</label>
                      <select {...register('day_number')} className="input-base bg-[var(--glass-bg)] dark:bg-slate-900">
                        <option value="" className="bg-white dark:bg-slate-900">—</option>
                        {[1, 2, 3, 4, 5, 6].map(d => (
                          <option key={d} value={d} className="bg-white dark:bg-slate-900">Day {d} — Nov {20 + d}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mb-1">Title *</label>
                    <input {...register('title')} placeholder="e.g. EasyCard reminder" className="input-base" />
                    {errors.title && <p className="text-xs text-red-500 mt-1">{errors.title.message}</p>}
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 block mb-1">Content</label>
                    <textarea
                      {...register('content')}
                      placeholder="Write your note here..."
                      rows={5}
                      className="input-base resize-none"
                    />
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" {...register('pinned')} className="w-4 h-4 rounded accent-primary" />
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Pin this note</span>
                  </label>
                  <button
                    type="submit"
                    className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-sm shadow-lg shadow-blue-500/20 hover:shadow-blue-500/35 transition-all"
                  >
                    {editingNote ? 'Save Changes' : 'Add Note'}
                  </button>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {deletingNote && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="fixed inset-x-6 top-1/2 -translate-y-1/2 z-50 bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-xl border border-[var(--glass-border)]"
            >
              <h3 className="text-base font-semibold text-gray-800 dark:text-white text-center mb-1">Delete Note?</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 text-center mb-5">This cannot be undone.</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setDeletingNote(null)}
                  className="py-3 rounded-xl bg-slate-500/10 hover:bg-slate-500/20 text-slate-700 dark:text-slate-300 font-semibold text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleDelete(deletingNote)}
                  className="py-3 rounded-xl bg-red-500 text-white font-semibold text-sm"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
