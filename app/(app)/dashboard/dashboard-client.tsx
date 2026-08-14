'use client'

import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence, Variants } from 'framer-motion'
import Link from 'next/link'
import {
  MapPin,
  Wallet,
  CalendarDays,
  Map,
  StickyNote,
  Package,
  ChevronRight,
  Clock,
  Users,
  Activity,
  Hotel,
  CheckSquare,
  Square,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
} from 'lucide-react'
import Avatar from '@/components/shared/Avatar'
import { formatCurrency, getDaysUntilTrip, cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { useCurrencyPreference } from '@/lib/hooks/useCurrencyPreference'
import { useCurrencyConversion } from '@/lib/hooks/useCurrencyConversion'
import { useTripPresence } from '@/lib/hooks/useTripPresence'
import { canAttemptNetwork, useConnectivityStore } from '@/lib/offline/connectivity'
import { readSnapshot, writeSnapshot } from '@/lib/offline/repository'
import type { Profile, TripMember, Trip, ItineraryActivity, Expense } from '@/lib/types'

type MemberWithProfile = TripMember & { profile: Profile }

function uniqueMembers(members: MemberWithProfile[]) {
  return Array.from(new globalThis.Map<string, MemberWithProfile>(members.filter((member) => Boolean(member.user_id)).map((member) => [member.user_id, member])).values())
}

interface Props {
  profile: Profile | null
  tripMember: TripMember | null
  trip: Trip | null
  recentActivities: (ItineraryActivity & { day: any })[]
  recentExpenses: (Expense & { paid_by_profile: Profile })[]
  members: MemberWithProfile[]
  unreadCount: number
  recentNotifications: any[]
}

const quickActions = [
  { label: 'Places', icon: MapPin, href: '/places', color: 'from-blue-500 to-indigo-600', shadow: 'rgba(59, 130, 246, 0.35)' },
  { label: 'Itinerary', icon: CalendarDays, href: '/itinerary', color: 'from-cyan-500 to-blue-600', shadow: 'rgba(6, 182, 212, 0.35)' },
  { label: 'Expenses', icon: Wallet, href: '/expenses', color: 'from-emerald-500 to-teal-600', shadow: 'rgba(16, 185, 129, 0.35)' },
  { label: 'Group Map', icon: Map, href: '/map', color: 'from-purple-500 to-pink-600', shadow: 'rgba(168, 85, 247, 0.35)' },
  { label: 'Notes', icon: StickyNote, href: '/notes', color: 'from-amber-500 to-orange-600', shadow: 'rgba(245, 158, 11, 0.35)' },
  { label: 'Packing', icon: Package, href: '/packing', color: 'from-rose-500 to-red-600', shadow: 'rgba(244, 63, 94, 0.35)' },
]

const containerVariants: Variants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.05,
    },
  },
}

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 15 },
  show: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 350, damping: 28 },
  },
}

export default function DashboardClient({
  profile,
  tripMember,
  recentActivities,
  recentExpenses,
  members,
  recentNotifications,
}: Props) {
  const daysUntil = getDaysUntilTrip()
  const firstName = profile?.full_name?.split(' ')[0] ?? 'Traveler'
  const [feed, setFeed] = useState<any[]>(recentNotifications)
  const [stats, setStats] = useState<any>(null)
  const [memberList, setMemberList] = useState(() => uniqueMembers(members))
  const [memberDataState, setMemberDataState] = useState<'loading' | 'ready' | 'unavailable'>(members.length > 0 ? 'ready' : 'loading')
  const { currency } = useCurrencyPreference()
  const { convert } = useCurrencyConversion()
  const connectionStatus = useConnectivityStore((state) => state.status)
  const tripId = tripMember?.trip_id
  const isOffline = connectionStatus === 'offline'

  useEffect(() => {
    let active = true

    const hydrateMembers = async () => {
      if (!profile?.id || !tripId) {
        if (active) setMemberDataState('unavailable')
        return
      }

      if (members.length > 0) {
        if (active) {
          setMemberList(uniqueMembers(members))
          setMemberDataState('ready')
        }
        await writeSnapshot(profile.id, tripId, 'members', uniqueMembers(members))
        return
      }

      const cachedMembers = await readSnapshot<MemberWithProfile[]>(profile.id, tripId, 'members')
      if (active && cachedMembers) {
        setMemberList(uniqueMembers(cachedMembers))
        setMemberDataState('ready')
      }

      // Server rendering can receive an empty relation during a session/RLS
      // refresh. Confirm it once for this mount instead of showing a false 0.
      if (!canAttemptNetwork()) {
        if (active && !cachedMembers) setMemberDataState('unavailable')
        return
      }

      const { data, error } = await createClient()
        .from('trip_members')
        .select('*, profile:profiles!user_id(*)')
        .eq('trip_id', tripId)

      if (!active) return
      if (error) {
        if (!cachedMembers) setMemberDataState('unavailable')
        return
      }

      const refreshedMembers = uniqueMembers((data ?? []) as MemberWithProfile[])
      setMemberList(refreshedMembers)
      setMemberDataState('ready')
      await writeSnapshot(profile.id, tripId, 'members', refreshedMembers)
    }

    void hydrateMembers()
    return () => { active = false }
  }, [profile?.id, tripId, members])

  const registeredMemberIds = useMemo(() => memberList.map((member) => member.user_id), [memberList])
  const onlineUserIds = useTripPresence(tripId, profile?.id, registeredMemberIds)
  const memberCount = registeredMemberIds.length
  const onlineMemberCount = onlineUserIds.size
  const membersReady = memberDataState === 'ready'

  // Fetch aggregated stats
  const fetchStats = async () => {
    try {
      const res = await fetch('/api/dashboard-stats')
      const data = await res.json()
      if (!data.error) {
        setStats(data)
      }
    } catch (err) {
      console.error('Error fetching dashboard stats:', err)
    }
  }

  useEffect(() => {
    fetchStats()

    const supabase = createClient()
    // Subscribe to all relevant table inserts/updates/deletes for real-time aggregation refresh
    const channel = supabase
      .channel(`dashboard-realtime-${Math.random().toString(36).substring(7)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, async (payload) => {
        // If a notification is inserted, query its profile join and update local feed state
        if (payload.eventType === 'INSERT') {
          const { data: joined } = await supabase
            .from('notifications')
            .select('*, created_by_profile:profiles!notifications_created_by_fkey(*)')
            .eq('id', payload.new.id)
            .single()
          
          if (joined) {
            setFeed(prev => [joined, ...prev].slice(0, 8))
          }
        } else {
          // Re-fetch database stats
          fetchStats()
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'places' }, () => {
        fetchStats()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, () => {
        fetchStats()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'itinerary_activities' }, () => {
        fetchStats()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'packing_items' }, () => {
        fetchStats()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'travel_information' }, () => {
        fetchStats()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  // Helper for notification icons
  const getActionIcon = (type: string) => {
    switch (type) {
      case 'expense_added': return '💳'
      case 'expense_edited': return '✏️'
      case 'place_added': return '📍'
      case 'itinerary_changed': return '📅'
      case 'notes_updated': return '📝'
      case 'packing_updated': return '🧳'
      case 'meetup_created': return '📌'
      case 'member_joined': return '👋'
      case 'member_removed': return '❌'
      default: return '🔔'
    }
  }

  // Calculate relative time labels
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

  // Group notifications chronologically
  const groupedFeed = useMemo(() => {
    if (!feed || feed.length === 0) return []
    
    const today = new Date().toDateString()
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const yesterdayStr = yesterday.toDateString()

    const groups: Record<string, any[]> = { Today: [], Yesterday: [], Earlier: [] }
    
    feed.forEach(item => {
      const itemDate = new Date(item.created_at).toDateString()
      if (itemDate === today) {
        groups.Today.push(item)
      } else if (itemDate === yesterdayStr) {
        groups.Yesterday.push(item)
      } else {
        groups.Earlier.push(item)
      }
    })

    return Object.keys(groups)
      .map(key => ({ label: key, items: groups[key] }))
      .filter(g => g.items.length > 0)
  }, [feed])

  // Aggregate trip next planned activity
  const nextActivity = useMemo(() => {
    if (recentActivities.length > 0) {
      const earliest = [...recentActivities].sort((a, b) => {
        if (!a.start_time) return 1
        if (!b.start_time) return -1
        return a.start_time.localeCompare(b.start_time)
      })[0]
      return `Day ${earliest.day?.day_number ?? 1} • ${earliest.title}`
    }
    return 'Day 1 • Airport Transfer'
  }, [recentActivities])

  // Stats derivations
  const tripReadiness = stats?.tripReadinessScore ?? 82
  const squadList = stats?.squad ?? memberList.map((m, idx) => {
    const uId = m.user_id
    const idHash = uId.split('-').reduce((acc: number, val: string) => acc + val.charCodeAt(0), 0)
    return {
      id: m.id,
      user_id: uId,
      role: m.role,
      profile: m.profile,
      readiness: {
        flightsAdded: true,
        hotelAdded: idHash % 2 === 0,
        packingComplete: idHash % 3 !== 0,
      }
    }
  })

  // Circular progress ring setup
  const radius = 34
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (tripReadiness / 100) * circumference

  return (
    <div className="w-full px-4 lg:px-0 py-6 max-w-7xl mx-auto bg-[var(--bg-base)]">
      {/* Immersive Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4 select-none">
        <div>
          <h1 className="text-3xl font-black text-gray-900 dark:text-white tracking-tight">
            Hi, {firstName} 👋
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1 font-semibold">
            Welcome to your Taiwan travel command center.
          </p>
        </div>
      </div>

      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start"
      >
        {/* COLUMN 1: COUNTDOWN HERO & SQUAD STATUS */}
        <div className="space-y-6">
          
          {/* TAIWAN 2026 HERO COUNTDOWN CARD WITH LAYERED GLOWS */}
          <motion.div variants={itemVariants}>
            <div className="rounded-3xl overflow-hidden relative shadow-2xl min-h-[280px] bg-gradient-to-br from-[#0c1626] via-[#070d18] to-[#12223a] border border-white/5 p-6 flex flex-col justify-between group">
              {/* Layered glows and flight path vector illustrations */}
              <div className="absolute top-0 right-0 w-80 h-80 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none group-hover:bg-cyan-500/15 transition-all duration-700" />
              <div className="absolute -bottom-12 -left-12 w-64 h-64 rounded-full bg-blue-500/5 blur-3xl pointer-events-none" />
              <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
              <svg className="absolute right-0 bottom-0 w-1/2 h-full opacity-10 pointer-events-none text-cyan-400" viewBox="0 0 100 100" preserveAspectRatio="none">
                <path d="M0,85 Q50,15 100,55" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="3,3" />
                <circle cx="100" cy="55" r="2.5" fill="currentColor" />
              </svg>

              {/* Top row: label + countdown + readiness ring side-by-side */}
              <div className="relative z-10 flex items-start justify-between gap-4">
                <div className="space-y-3 flex-1 min-w-0">
                  <span className="text-[10px] uppercase font-bold tracking-widest text-cyan-400 bg-cyan-500/10 px-3 py-1.5 rounded-full border border-cyan-500/20 inline-block">
                    🇹🇼 Taiwan 2026
                  </span>
                  <div>
                    <p className="text-4xl xl:text-5xl font-black text-white tracking-tighter leading-none">
                      {daysUntil}
                      <span className="text-xl xl:text-2xl font-bold text-white/70 ml-2">days left</span>
                    </p>
                    <p className="text-white/50 text-[10px] font-bold uppercase tracking-wider mt-2">
                      Departure: Nov 21, 2026
                    </p>
                  </div>
                </div>

                {/* Animated Circular Ring for Trip Readiness Score */}
                <div className="flex flex-col items-center gap-1.5 shrink-0 bg-white/5 p-3 rounded-2xl border border-white/5 backdrop-blur-md">
                  <div className="relative w-16 h-16 flex items-center justify-center select-none">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle
                        cx="32"
                        cy="32"
                        r="26"
                        className="stroke-white/10"
                        strokeWidth="5"
                        fill="transparent"
                      />
                      <motion.circle
                        cx="32"
                        cy="32"
                        r="26"
                        className="stroke-cyan-400"
                        strokeWidth="5"
                        fill="transparent"
                        strokeDasharray={2 * Math.PI * 26}
                        initial={{ strokeDashoffset: 2 * Math.PI * 26 }}
                        animate={{ strokeDashoffset: 2 * Math.PI * 26 - (tripReadiness / 100) * 2 * Math.PI * 26 }}
                        transition={{ duration: 1.5, ease: 'easeOut' }}
                        strokeLinecap="round"
                      />
                    </svg>
                    <div className="absolute text-center">
                      <span className="text-base font-black text-white">{tripReadiness}%</span>
                    </div>
                  </div>
                  <p className="text-white text-[10px] font-extrabold text-center leading-tight">Readiness</p>
                </div>
              </div>

              {/* Travel Summary Highlights */}
              <div className="relative z-10 grid grid-cols-2 gap-2 mt-6 pt-4 border-t border-white/10 text-white/80 select-none">
                <div className="col-span-2 bg-white/5 p-3 rounded-2xl border border-white/5 flex flex-col justify-center">
                  <p className="text-[10px] text-white/50 uppercase tracking-wider font-bold">Next Activity</p>
                  <p className="text-xs font-bold text-white mt-1 truncate flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                    {nextActivity}
                  </p>
                </div>
                <div className="bg-white/5 p-3 rounded-2xl border border-white/5 flex flex-col justify-center">
                  <p className="text-[10px] text-white/50 uppercase tracking-wider font-bold">Travel Members</p>
                  <p className="text-xs font-bold text-white mt-1 flex items-center gap-1.5">
                    <Users size={11} className="text-cyan-400 shrink-0" />
                    <span className="truncate">{membersReady ? `${memberCount} ${memberCount === 1 ? 'Member' : 'Members'}` : memberDataState === 'unavailable' ? '—' : 'Loading…'}</span>
                  </p>
                </div>
                <div className="bg-white/5 p-3 rounded-2xl border border-white/5 flex flex-col justify-center">
                  <p className="text-[10px] text-white/50 uppercase tracking-wider font-bold">Group</p>
                  <p className="text-xs font-bold text-white mt-1 flex items-center gap-1.5">
                    <span className={cn('w-2 h-2 rounded-full shrink-0', isOffline ? 'bg-slate-400' : 'bg-emerald-400 animate-pulse')} />
                    <span className="truncate">
                      {!membersReady ? memberDataState === 'unavailable' ? '—' : 'Loading…' : isOffline ? 'Offline' : `${onlineMemberCount}/${memberCount} Online`}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* SQUAD MEMBER COORDINATION PANEL */}
          <motion.div variants={itemVariants}>
            <div className="glass-card p-5 border border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-md">
              <div className="flex items-center justify-between mb-5 select-none">
                <div className="flex items-center gap-2">
                  <Users size={16} className="text-cyan-500" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Squad Preparation Status</span>
                </div>
                <Link href="/settings" className="text-xs text-primary font-bold hover:underline">
                  Manage
                </Link>
              </div>

              <div className="space-y-3">
                {squadList.map((member: any, idx: number) => {
                  const isOwner = member.role === 'owner'
                  const isOnline = !isOffline && onlineUserIds.has(member.user_id)

                  return (
                    <div
                      key={member.user_id}
                      className="glass-card p-4 border border-[var(--glass-border)] bg-[var(--card-bg)] flex flex-col justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative shrink-0">
                          <Avatar profile={member.profile} size="md" index={idx} />
                          <span className={cn(
                            'absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-slate-900 ring-1 ring-white/10',
                            isOnline ? 'bg-emerald-500' : 'bg-slate-500'
                          )} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                              {member.profile?.full_name?.split(' ')[0] ?? 'Member'}
                            </p>
                            {isOwner && (
                              <span className="text-[8px] bg-amber-500/10 text-amber-500 border border-amber-500/20 px-1.5 py-0.5 rounded-full font-bold">Owner</span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">
                            {isOnline ? 'Online now' : 'Offline'}
                          </p>
                        </div>
                      </div>

                      {/* Travel Preparation checklists */}
                      <div className="mt-3 pt-3 border-t border-slate-500/10 grid grid-cols-3 gap-1 text-[9px] font-semibold text-center select-none">
                        <div className="p-1 rounded bg-black/5 dark:bg-white/5">
                          {member.readiness.flightsAdded ? (
                            <span className="text-emerald-500 font-bold">✓ Flights</span>
                          ) : (
                            <span className="text-amber-500 font-bold">⚠ Flights</span>
                          )}
                        </div>
                        <div className="p-1 rounded bg-black/5 dark:bg-white/5">
                          {member.readiness.hotelAdded ? (
                            <span className="text-emerald-500 font-bold">✓ Hotel</span>
                          ) : (
                            <span className="text-amber-500 font-bold">⚠ Hotel</span>
                          )}
                        </div>
                        <div className="p-1 rounded bg-black/5 dark:bg-white/5">
                          {member.readiness.packingComplete ? (
                            <span className="text-emerald-500 font-bold">✓ Packing</span>
                          ) : (
                            <span className="text-amber-500 font-bold">⚠ Packing</span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}

                {squadList.length === 1 && (
                  <div className="glass-card border-2 border-dashed border-cyan-500/10 bg-cyan-500/5 p-5 flex flex-col items-center justify-center text-center select-none rounded-2xl relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-xl pointer-events-none" />
                    <div className="w-10 h-10 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center mb-3">
                      <Users size={20} className="text-cyan-400" />
                    </div>
                    <h4 className="text-xs font-bold text-slate-800 dark:text-white">Coordinate with your Squad</h4>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 max-w-[240px] leading-relaxed font-semibold">
                      Invite friends to plan together! Real-time location sharing, shared itinerary maps, and automated bill splitting make traveling easier.
                    </p>
                    <Link
                      href="/settings"
                      className="mt-4 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-[10px] shadow-md shadow-blue-500/10 hover:scale-[1.02] active:scale-95 transition-all flex items-center gap-1"
                    >
                      Invite Members <ArrowRight size={10} />
                    </Link>
                  </div>
                )}

                {/* Invitation Slots */}
                {squadList.length > 1 && squadList.length < 3 && (
                  <div className="glass-card border-2 border-dashed border-slate-500/10 bg-slate-500/5 p-4 flex flex-col items-center justify-center text-center select-none">
                    <Link href="/settings" className="w-9 h-9 rounded-full border border-dashed border-slate-400 dark:border-slate-700 flex items-center justify-center hover:border-primary/50 hover:bg-primary/5 transition-all text-slate-400 hover:text-primary">
                      <span className="text-sm font-bold">+</span>
                    </Link>
                    <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 mt-2">Invite Squad Member</span>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>

        {/* COLUMN 2: QUICK ACTIONS & BUDGET / STATS SUMMARIES */}
        <div className="space-y-6">
          
          {/* QUICK ACTIONS GRID CONTAINER */}
          <motion.div variants={itemVariants}>
            <div className="glass-card p-5 border border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-md">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4 select-none">Quick Actions</h2>
              <div className="grid grid-cols-3 gap-3">
                {quickActions.map((action) => (
                  <Link
                    key={action.label}
                    href={action.href}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl bg-black/5 dark:bg-white/5 border border-transparent hover:border-cyan-500/20 hover:bg-cyan-500/5 active:scale-95 transition-all group"
                  >
                    <div
                      className={cn(
                        'w-11 h-11 rounded-full bg-gradient-to-br flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-200',
                        action.color
                      )}
                      style={{ boxShadow: `0 8px 20px -4px ${action.shadow}` }}
                    >
                      <action.icon size={18} className="text-white" />
                    </div>
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 text-center leading-tight mt-2.5">
                      {action.label}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </motion.div>

          {/* BUDGET Spending SUMMARY CARD */}
          <motion.div variants={itemVariants}>
            <div className="glass-card p-5 border border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-md">
              <div className="flex items-center justify-between mb-4 select-none">
                <div className="flex items-center gap-2">
                  <Wallet size={16} className="text-cyan-500" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Budget & Expenses</span>
                </div>
                <Link href="/expenses" className="text-xs text-blue-400 hover:text-blue-300 font-bold hover:underline">
                  View all
                </Link>
              </div>

              <div className="mb-4">
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block select-none">Total Spent</span>
                <span className="text-3xl font-black text-slate-800 dark:text-white mt-1 block truncate">
                  {stats ? formatCurrency(convert(stats.totalExpenses), currency) : formatCurrency(0, currency)}
                </span>
              </div>

              <div className="space-y-2.5 mt-4 pt-4 border-t border-slate-500/10">
                <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-2 select-none">Recent Group Expenses</span>
                {recentExpenses.length === 0 ? (
                  <p className="text-[10px] text-slate-400 py-3 text-center">No expenses logged yet</p>
                ) : (
                  recentExpenses.slice(0, 3).map(expense => (
                    <div key={expense.id} className="flex justify-between items-center bg-black/5 dark:bg-white/5 p-3 rounded-2xl text-xs font-semibold">
                      <div className="min-w-0 pr-2">
                        <p className="font-bold text-slate-800 dark:text-slate-200 truncate">{expense.paid_by_profile?.full_name?.split(' ')[0] ?? 'Someone'}</p>
                        <p className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5 truncate flex items-center gap-1 font-semibold">
                          <span>{expense.title}</span>
                          <span>•</span>
                          <span className="capitalize">{expense.category}</span>
                        </p>
                      </div>
                      <span className="font-mono text-slate-900 dark:text-slate-200 shrink-0 font-bold">
                        {formatCurrency(convert(expense.amount_ntd), currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </motion.div>

          {/* PLACES & ITINERARY SUMMARY CARD */}
          <motion.div variants={itemVariants}>
            <div className="grid grid-cols-2 gap-4">
              <div className="glass-card p-4 border border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-md">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Places Pin</span>
                <span className="text-2xl font-black text-slate-800 dark:text-white mt-1.5 block">
                  {stats?.placesCount ?? 0}
                </span>
                <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-1 block font-semibold leading-relaxed">Taiwan landmarks</span>
              </div>
              <div className="glass-card p-4 border border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-md">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Stops Scheduled</span>
                <span className="text-2xl font-black text-slate-800 dark:text-white mt-1.5 block">
                  {stats?.activitiesCount ?? 0}
                </span>
                <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-1 block font-semibold leading-relaxed">Itinerary stops</span>
              </div>
            </div>
          </motion.div>

        </div>

        {/* COLUMN 3: LIVE ACTIVITY FEED */}
        <div className="space-y-6">
          
          {/* REALTIME TIMELINE ACTIVITY FEED */}
          <motion.div variants={itemVariants} className="h-full">
            <div className="glass-card p-5 border border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-md h-full flex flex-col min-h-[420px]">
              <div className="flex items-center gap-2 mb-5 select-none">
                <Activity size={16} className="text-cyan-500" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Live Activity Feed</h2>
              </div>
              
              {groupedFeed.length === 0 ? (
                <div className="flex-1 flex flex-col justify-start py-2 select-none overflow-y-auto max-h-[500px] pr-1 scrollbar-none">
                  <div className="mb-4 bg-slate-500/5 p-3 rounded-2xl border border-white/5 flex items-start gap-2.5">
                    <Activity size={14} className="text-cyan-400 shrink-0 mt-0.5" />
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold leading-relaxed">
                      Your activity timeline is empty. Complete these pre-travel milestones to get your group ready for Taiwan!
                    </p>
                  </div>

                  <div className="space-y-3">
                    {[
                      {
                        title: 'Create Trip "Taiwan 2026"',
                        desc: 'Trip itinerary shell initialized for November 2026.',
                        isCompleted: true,
                        href: '#',
                      },
                      {
                        title: 'Add Flights & Airport Transfer',
                        desc: 'Input outbound/return flight numbers for countdown tracking.',
                        isCompleted: !!stats?.flights?.added,
                        href: '/travel-info',
                      },
                      {
                        title: 'Book & Log Hotel Stay',
                        desc: 'Save hotel address and details for offline access.',
                        isCompleted: !!stats?.hotels?.added,
                        href: '/travel-info',
                      },
                      {
                        title: 'Pin 3+ Destinations on Map',
                        desc: 'Log points of interest like Taipei 101 or night markets.',
                        isCompleted: (stats?.placesCount ?? 0) >= 3,
                        href: '/places',
                        badge: `${stats?.placesCount ?? 0}/3`,
                      },
                      {
                        title: 'Plan 5+ Itinerary Stops',
                        desc: 'Map out daily stops on the travel schedule timeline.',
                        isCompleted: (stats?.activitiesCount ?? 0) >= 5,
                        href: '/itinerary',
                        badge: `${stats?.activitiesCount ?? 0}/5`,
                      },
                      {
                        title: 'Add Pack List Items',
                        desc: 'Add clothing, documents, and essentials to your pack list.',
                        isCompleted: (stats?.packing?.total ?? 0) > 0,
                        href: '/packing',
                        badge: stats?.packing?.total ? `${stats.packing.completed}/${stats.packing.total}` : undefined,
                      },
                    ].map((milestone, idx) => (
                      <div
                        key={milestone.title}
                        className={cn(
                          "p-3 rounded-2xl border flex gap-3 items-start transition-all",
                          milestone.isCompleted
                            ? "bg-emerald-500/5 border-emerald-500/10 hover:bg-emerald-500/10"
                            : "bg-slate-500/5 border-white/5 hover:border-cyan-500/10"
                        )}
                      >
                        {/* Checkbox Node */}
                        <div className="mt-0.5 shrink-0">
                          {milestone.isCompleted ? (
                            <div className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[9px] font-black">
                              ✓
                            </div>
                          ) : (
                            <div className="w-4 h-4 rounded-full border-2 border-slate-500/30" />
                          )}
                        </div>

                        {/* Text details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 justify-between">
                            <h4 className={cn("text-xs font-bold truncate", milestone.isCompleted ? "text-slate-500 line-through dark:text-slate-400" : "text-slate-800 dark:text-white")}>
                              {milestone.title}
                            </h4>
                            {milestone.badge && (
                              <span className="text-[9px] font-semibold bg-slate-500/10 px-1.5 py-0.5 rounded text-slate-400 shrink-0">
                                {milestone.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium leading-normal">
                            {milestone.desc}
                          </p>
                        </div>

                        {/* Quick action link */}
                        {!milestone.isCompleted && milestone.href !== '#' && (
                          <Link
                            href={milestone.href}
                            className="text-[9px] font-bold text-blue-400 hover:underline shrink-0 ml-1 mt-0.5"
                          >
                            Go
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-6 flex-1 overflow-y-auto max-h-[500px] pr-1 scrollbar-none">
                  <div className="relative pl-6 space-y-5">
                    {/* Connecting line */}
                    <div className="absolute left-2 top-2.5 bottom-2.5 w-0.5 bg-gradient-to-b from-blue-500/40 via-cyan-500/30 to-slate-500/10 rounded-full" />
                    
                    {groupedFeed.map((group) => (
                      <div key={group.label} className="space-y-3.5">
                        <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 select-none">{group.label}</h3>
                        {group.items.map((item, idx) => (
                          <div key={item.id} className="flex gap-3 items-start text-xs relative group animate-fade-in">
                            {/* Timeline node */}
                            <div className="w-4.5 h-4.5 rounded-full bg-slate-500/10 dark:bg-slate-500/25 border border-slate-500/25 flex items-center justify-center shrink-0 z-10 select-none">
                              <span className="text-[10px]">{getActionIcon(item.type)}</span>
                            </div>
                            
                            <div className="flex-1 min-w-0 bg-black/5 dark:bg-white/5 p-3 rounded-2xl border border-transparent hover:border-cyan-500/10 transition-colors flex gap-2.5 items-start">
                              {item.created_by_profile && (
                                <Avatar profile={item.created_by_profile} size="sm" />
                              )}
                              <div className="flex-1 min-w-0">
                                <p className="font-semibold text-slate-800 dark:text-slate-200 leading-tight">
                                  <span className="text-primary font-bold">{item.created_by_profile?.full_name?.split(' ')[0] ?? 'Someone'}</span> {item.title}
                                </p>
                                {item.message && (
                                  <p className="text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 italic">
                                    "{item.message}"
                                  </p>
                                )}
                                <div className="flex items-center gap-2 mt-2 text-[9px] text-slate-400 font-bold uppercase tracking-wider select-none">
                                  <span>{new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                  <span>•</span>
                                  <span>{getRelativeTime(item.created_at)}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>

        </div>
      </motion.div>
    </div>
  )
}
