'use client'

import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  LayoutDashboard,
  MapPin,
  CalendarDays,
  Wallet,
  Map,
  MoreHorizontal,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const navItems = [
  { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { href: '/places', label: 'Places', icon: MapPin },
  { href: '/itinerary', label: 'Itinerary', icon: CalendarDays },
  { href: '/expenses', label: 'Expenses', icon: Wallet },
  { href: '/map', label: 'Map', icon: Map },
  { href: '/more', label: 'More', icon: MoreHorizontal },
]

interface BottomNavProps {
  onMoreClick: () => void
}

export default function BottomNav({ onMoreClick }: BottomNavProps) {
  const pathname = usePathname()

  const isMoreActive = ['/notes', '/travel-info', '/transit', '/notifications', '/settings'].some(
    (p) => pathname.startsWith(p)
  )

  return (
    <nav
      className="fixed z-40 glass rounded-2xl shadow-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-2xl"
      style={{
        bottom: 'calc(0.75rem + env(safe-area-inset-bottom))',
        left: '0.75rem',
        right: '0.75rem',
        height: '64px',
      }}
    >
      <div className="flex items-stretch h-full px-1.5">
        {navItems.map((item) => {
          const isMore = item.href === '/more'
          const isActive = isMore
            ? isMoreActive
            : pathname === item.href || pathname.startsWith(item.href + '/')

          const iconElement = (
            <motion.div
              animate={{
                scale: isActive ? 1.15 : 1.0,
                y: isActive ? -2 : 0,
              }}
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              className={cn(
                'flex flex-col items-center justify-center gap-1 text-gray-400 active:text-gray-600 transition-colors',
                isActive ? 'text-primary' : ''
              )}
            >
              <item.icon
                size={20}
                strokeWidth={isActive ? 2.3 : 1.8}
                className={cn('transition-colors duration-200', isActive ? 'text-primary' : 'text-gray-400 dark:text-gray-500')}
              />
              <span className={cn('text-[9px] font-semibold tracking-wide transition-colors', isActive ? 'text-primary' : 'text-gray-400 dark:text-gray-500')}>
                {item.label}
              </span>
            </motion.div>
          )

          if (isMore) {
            return (
              <button
                key="more"
                onClick={onMoreClick}
                className="flex-1 flex flex-col items-center justify-center relative select-none"
              >
                {isActive && (
                  <motion.div
                    layoutId="bottom-nav-active"
                    className="absolute inset-0 bg-primary/5 rounded-xl border border-primary/10 -z-10"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  />
                )}
                {iconElement}
              </button>
            )
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex-1 flex flex-col items-center justify-center relative select-none"
            >
              {isActive && (
                <motion.div
                  layoutId="bottom-nav-active"
                  className="absolute inset-x-1 inset-y-1.5 bg-primary/5 dark:bg-primary/10 rounded-xl border border-primary/15 -z-10"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                />
              )}
              {iconElement}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
