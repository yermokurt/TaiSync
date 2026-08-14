'use client'

import { useState, useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import {
  LayoutDashboard,
  MapPin,
  CalendarDays,
  Wallet,
  Map,
  StickyNote,
  Plane,
  Train,
  Bell,
  Settings,
  Package,
  X,
  ChevronRight,
  Plus,
} from 'lucide-react'
import BottomNav from './BottomNav'
import TopBar from './TopBar'
import { createClient } from '@/lib/supabase/client'
import type { MemberRole } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/lib/stores/useUIStore'
import { useOnlinePresence } from '@/lib/hooks/useOnlinePresence'
import SyncStatus from './SyncStatus'

const desktopNavItems = [
  { href: '/dashboard', label: 'Home', icon: LayoutDashboard, description: 'Overview' },
  { href: '/places', label: 'Places', icon: MapPin, description: 'Destinations' },
  { href: '/itinerary', label: 'Itinerary', icon: CalendarDays, description: 'Daily schedule' },
  { href: '/expenses', label: 'Expenses', icon: Wallet, description: 'Budget splits' },
  { href: '/map', label: 'Group Map', icon: Map, description: 'Realtime pins' },
  { href: '/notes', label: 'Notes', icon: StickyNote, description: 'Shared notes' },
  { href: '/travel-info', label: 'Travel Info', icon: Plane, description: 'Flights & hotels' },
  { href: '/transit', label: 'Taiwan Transit', icon: Train, description: 'MRT & Rail' },
  { href: '/notifications', label: 'Notifications', icon: Bell, description: 'Trip updates' },
  { href: '/settings', label: 'Settings', icon: Settings, description: 'Settings' },
]

const moreMenuItems = [
  { href: '/notes', label: 'Notes', icon: StickyNote, description: 'Shared trip notes' },
  { href: '/travel-info', label: 'Travel Info', icon: Plane, description: 'Flights, hotels & emergency' },
  { href: '/transit', label: 'Taiwan Transit', icon: Train, description: 'MRT, TRA, THSR & Bus' },
  { href: '/notifications', label: 'Notifications', icon: Bell, description: 'Trip updates' },
  { href: '/settings', label: 'Settings', icon: Settings, description: 'Profile & preferences' },
]

interface AppShellProps {
  children: React.ReactNode
  tripId: string
  userRole: MemberRole
}

export default function AppShell({ children, tripId, userRole }: AppShellProps) {
  const [showMore, setShowMore] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const pathname = usePathname()
  const supabase = createClient()
  const uiStore = useUIStore()

  // Automatically set is_online = true for the current user across all pages
  useOnlinePresence()

  const fabPaths = ['/places', '/expenses', '/itinerary', '/notes', '/map']
  const showFab = fabPaths.some(p => pathname === p || pathname.startsWith(p + '/'))

  const handleFabClick = () => {
    if (pathname.startsWith('/places')) {
      uiStore.openAddPlace()
    } else if (pathname.startsWith('/expenses')) {
      uiStore.openAddExpense()
    } else if (pathname.startsWith('/itinerary')) {
      uiStore.openAddActivity()
    } else if (pathname.startsWith('/notes')) {
      uiStore.openAddNote()
    } else if (pathname.startsWith('/map')) {
      uiStore.openCreateMeetup()
    }
  }

  // Close more menu on route change
  useEffect(() => {
    setShowMore(false)
  }, [pathname])

  // Fetch unread notification count
  useEffect(() => {
    const fetchUnread = async () => {
      const { count } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('read', false)

      setUnreadCount(count ?? 0)
    }
    fetchUnread()

    // Subscribe to new notifications
    const channel = supabase
      .channel('notifications-badge')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
      }, () => {
        fetchUnread()
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [])

  // Get page title from pathname
  const getTitle = () => {
    const map: Record<string, string> = {
      '/dashboard': 'Dashboard',
      '/places': 'Places',
      '/itinerary': 'Itinerary',
      '/expenses': 'Expenses',
      '/map': 'Group Map',
      '/notes': 'Notes',
      '/travel-info': 'Travel Info',
      '/transit': 'Taiwan Transit',
      '/notifications': 'Notifications',
      '/settings': 'Settings',
    }
    for (const [key, val] of Object.entries(map)) {
      if (pathname.startsWith(key)) return val
    }
    return 'TaiSync'
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-base)] text-[var(--text-primary)] flex w-full">
      {/* Desktop Left Sidebar Navigation */}
      <aside className="hidden lg:flex w-72 flex-col border-r border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-md p-6 fixed top-0 left-0 h-screen shrink-0 z-20">
        {/* Brand Logo & Name */}
        <div className="flex items-center gap-3.5 mb-8 select-none">
          <div className="w-11 h-11 rounded-2xl overflow-hidden shadow-md ring-2 ring-primary/25 shrink-0">
            <img
              src="/TaiSync_Logo.png"
              alt="TaiSync"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <h1 className="text-xl font-black text-gray-800 dark:text-white tracking-tight leading-none">TaiSync</h1>
            <p className="text-[10px] text-gray-400 dark:text-gray-500 font-bold uppercase tracking-wider mt-1">Taiwan Trip 2026</p>
          </div>
        </div>

        {/* Sidebar Nav Links */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto pr-1">
          {desktopNavItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href + '/'))
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all select-none border border-transparent',
                  isActive
                    ? 'bg-primary/10 dark:bg-primary/20 text-primary border-primary/20 shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                )}
              >
                <item.icon
                  size={18}
                  strokeWidth={isActive ? 2.3 : 1.8}
                  className={cn('shrink-0', isActive ? 'text-primary' : 'text-gray-400 dark:text-gray-500')}
                />
                <div className="flex-1 text-left">
                  <span>{item.label}</span>
                </div>
                {item.href === '/notifications' && unreadCount > 0 && (
                  <span className="w-5 h-5 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center animate-pulse shrink-0">
                    {unreadCount}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>
      </aside>

      {/* Spacer for Fixed Sidebar */}
      <div className="hidden lg:block w-72 shrink-0" />

      {/* Main Content Pane */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* TopBar on mobile/tablet */}
        <div className="lg:hidden">
          <TopBar
            title={getTitle()}
            showBack={pathname.split('/').length > 2}
            unreadCount={unreadCount}
          />
        </div>

        {/* Page Content */}
        <main
          className="flex-1 min-w-0"
          style={{
            paddingTop: 'calc(3.5rem + env(safe-area-inset-top))',
            paddingBottom: 'calc(var(--nav-height) + env(safe-area-inset-bottom) + 1.5rem)',
          }}
        >
          {/* Apply responsive override class in styling layout for large screens */}
          <div className="w-full h-full lg:pt-8 lg:pb-8 lg:px-8">
            {children}
          </div>
        </main>

        {/* Bottom Nav on mobile/tablet */}
        <div className="lg:hidden">
          <BottomNav onMoreClick={() => setShowMore(true)} />
        </div>
      </div>

      {/* More Menu Bottom Sheet (Mobile Only) */}
      <AnimatePresence>
        {showMore && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
              onClick={() => setShowMore(false)}
            />

            {/* Sheet */}
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 400, damping: 40 }}
              className="bottom-sheet fixed inset-x-0 bottom-0 z-50"
            >
              <div className="bottom-sheet-handle" />

              <div className="px-4 pb-4">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-semibold text-gray-800 dark:text-white">More</h2>
                  <button
                    onClick={() => setShowMore(false)}
                    className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 dark:bg-white/5 text-gray-500 hover:bg-gray-200 dark:hover:bg-white/10 transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {moreMenuItems.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="flex flex-col items-center gap-2 p-3 rounded-2xl bg-gray-50 dark:bg-white/5 hover:bg-primary-50 dark:hover:bg-primary-500/10 active:bg-primary-100 transition-colors text-center border border-transparent hover:border-primary-500/20"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-gradient-primary flex items-center justify-center shadow-sm">
                        <item.icon size={20} className="text-white" />
                      </div>
                      <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 leading-tight">
                        {item.label}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Global FAB */}
      {showFab && (
        <button
          onClick={handleFabClick}
          className="fab"
          aria-label="Add Item"
        >
          <Plus size={26} />
        </button>
      )}
      <SyncStatus />
    </div>
  )
}
