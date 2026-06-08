'use client'

import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Bell, CheckCheck, Info, Wallet, MapPin, CalendarDays, StickyNote, UserPlus, Package, Clock } from 'lucide-react'
import { useNotificationsStore } from '@/lib/stores/useNotificationsStore'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import type { NotificationType } from '@/lib/types'

const NOTIFICATION_ICONS: Record<NotificationType, any> = {
  expense_added: Wallet,
  expense_edited: Wallet,
  place_added: MapPin,
  itinerary_changed: CalendarDays,
  notes_updated: StickyNote,
  member_joined: UserPlus,
  member_removed: UserPlus,
  packing_updated: Package,
  meetup_created: MapPin,
  general: Bell,
}

const NOTIFICATION_COLORS: Record<NotificationType, string> = {
  expense_added: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-emerald-500/5',
  expense_edited: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-emerald-500/5',
  place_added: 'bg-teal-500/10 text-teal-400 border border-teal-500/20 shadow-teal-500/5',
  itinerary_changed: 'bg-blue-500/10 text-blue-400 border border-blue-500/20 shadow-blue-500/5',
  notes_updated: 'bg-amber-500/10 text-amber-400 border border-amber-500/20 shadow-amber-500/5',
  member_joined: 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shadow-indigo-500/5',
  member_removed: 'bg-rose-500/10 text-rose-400 border border-rose-500/20 shadow-rose-500/5',
  packing_updated: 'bg-orange-500/10 text-orange-400 border border-orange-500/20 shadow-orange-500/5',
  meetup_created: 'bg-rose-500/10 text-rose-400 border border-rose-500/20 shadow-rose-500/5',
  general: 'bg-slate-500/10 text-slate-400 border border-slate-500/20 shadow-slate-500/5',
}

export default function NotificationsPage() {
  const { notifications, unreadCount, isLoading, fetchNotifications, markAsRead, markAllAsRead, subscribeToChanges } = useNotificationsStore()
  const [tripId, setTripId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | null = null

    const init = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!active || !user) return
      setUserId(user.id)
      const { data: member } = await supabase.from('trip_members').select('trip_id').eq('user_id', user.id).single()
      if (!active) return
      if (member) setTripId(member.trip_id)

      await fetchNotifications()

      if (!active) return
      unsubscribe = subscribeToChanges(user.id)
    }
    init()

    return () => {
      active = false
      if (unsubscribe) {
        unsubscribe()
      }
    }
  }, [])

  const getRelativeGroup = (dateStr: string) => {
    const today = new Date().toDateString()
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const yesterdayStr = yesterday.toDateString()

    const itemDate = new Date(dateStr).toDateString()
    if (itemDate === today) return 'Today'
    if (itemDate === yesterdayStr) return 'Yesterday'
    return 'Earlier'
  }

  const groupedNotifications = useMemo(() => {
    const groups: Record<string, typeof notifications> = { Today: [], Yesterday: [], Earlier: [] }
    notifications.forEach(n => {
      const groupKey = getRelativeGroup(n.created_at)
      groups[groupKey].push(n)
    })
    return Object.entries(groups).filter(([_, items]) => items.length > 0)
  }, [notifications])

  const getRelativeTime = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 1) return 'just now'
    if (mins < 60) return `${mins}m ago`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours}h ago`
    const days = Math.floor(hours / 24)
    return `${days}d ago`
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-base)] pb-32">
      {/* Page Header */}
      <div className="px-4 pt-5 pb-3">
        <h1 className="text-2xl font-black bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
          Activity Center
        </h1>
        <p className="text-xs text-slate-400 mt-1 font-semibold">Track real-time squad actions and trip updates</p>
      </div>

      {/* Header controls */}
      <div className="px-4 pt-2 pb-3 flex items-center justify-between select-none">
        {unreadCount > 0 ? (
          <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">
            <span className="text-blue-400 font-black">{unreadCount}</span> Unread Updates
          </p>
        ) : (
          <p className="text-xs text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">All caught up! 🎉</p>
        )}
        {unreadCount > 0 && tripId && (
          <button
            onClick={() => markAllAsRead(tripId)}
            className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 font-bold transition-colors"
          >
            <CheckCheck size={14} /> Mark all read
          </button>
        )}
      </div>

      {/* Content */}
      <div className="px-4 mt-2">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center py-24 text-center glass-card relative overflow-hidden">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />
            <div className="w-16 h-16 rounded-2xl bg-slate-500/5 border border-white/5 flex items-center justify-center mb-5 shadow-inner">
              <Bell size={24} className="text-slate-400 dark:text-slate-600" />
            </div>
            <p className="text-slate-800 dark:text-white font-bold text-sm">No updates yet</p>
            <p className="text-slate-500 dark:text-slate-500 text-xs mt-1 leading-normal max-w-xs mx-auto font-medium">
              Realtime squad updates, itinerary adjustments, and shared expense modifications will feed here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedNotifications.map(([dateGroup, items]) => (
              <div key={dateGroup} className="space-y-4">
                <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">{dateGroup}</p>
                
                {/* Timeline wrapper */}
                <div className="relative pl-6 space-y-4">
                  {/* Vertical connecting line */}
                  <div className="absolute left-2 top-3 bottom-3 w-0.5 bg-gradient-to-b from-blue-500/40 via-cyan-500/25 to-slate-500/5 rounded-full" />
                  
                  {items.map((notif, idx) => {
                    const Icon = NOTIFICATION_ICONS[notif.type] ?? Bell
                    const colorClass = NOTIFICATION_COLORS[notif.type] ?? 'bg-slate-500/10 text-slate-400'

                    return (
                      <motion.div
                        key={notif.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.03, type: 'spring', stiffness: 350, damping: 30 }}
                        onClick={() => !notif.read && markAsRead(notif.id)}
                        className={cn(
                          'relative flex gap-4 items-start group'
                        )}
                      >
                        {/* Timeline node dot */}
                        <div className={cn(
                          'absolute left-[-21px] top-4.5 w-2 h-2 rounded-full ring-4 ring-[var(--bg-base)] z-10 transition-all duration-300',
                          notif.read ? 'bg-slate-500/40 ring-slate-900/40' : 'bg-blue-400 ring-slate-900 shadow-[0_0_8px_rgba(59,130,246,0.6)]'
                        )} />

                        <div className={cn(
                          'flex-1 glass-card border p-4 flex items-start gap-4 transition-all duration-300 bg-[var(--card-bg)] hover:bg-[var(--glass-bg)]',
                          notif.read ? 'border-white/5 opacity-70' : 'border-blue-500/20 shadow-md shadow-blue-500/5 hover:border-blue-500/30'
                        )}>
                          {/* Left icon wrapper */}
                          <div className={cn('w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-md', colorClass)}>
                            <Icon size={18} />
                          </div>

                          {/* Message details */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-3">
                              <h3 className="text-xs font-bold text-slate-800 dark:text-white leading-snug">{notif.title}</h3>
                              {!notif.read && (
                                <span className="text-[8px] bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded-full font-black uppercase shrink-0">New</span>
                              )}
                            </div>
                            {notif.message && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium leading-relaxed leading-relaxed">{notif.message}</p>
                            )}
                            <div className="flex items-center gap-1.5 mt-2.5 text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider select-none">
                              <Clock size={10} />
                              <span>{new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                              <span>•</span>
                              <span>{getRelativeTime(notif.created_at)}</span>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
