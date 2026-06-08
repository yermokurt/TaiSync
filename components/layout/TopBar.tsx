'use client'

import { useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import { useTheme } from 'next-themes'
import { ArrowLeft, Bell, Sun, Moon, Laptop } from 'lucide-react'
import { cn } from '@/lib/utils'
import NotificationBadge from '@/components/notifications/NotificationBadge'

interface TopBarProps {
  title?: string
  showBack?: boolean
  transparent?: boolean
  rightElement?: React.ReactNode
  onNotificationsClick?: () => void
  unreadCount?: number
}

export default function TopBar({
  title,
  showBack = false,
  transparent = false,
  rightElement,
  unreadCount = 0,
}: TopBarProps) {
  const router = useRouter()
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const toggleTheme = () => {
    if (theme === 'light') setTheme('dark')
    else if (theme === 'dark') setTheme('system')
    else setTheme('light')
  }

  const getThemeIcon = () => {
    if (!mounted) return <Moon size={18} className="text-gray-400" />
    if (theme === 'light') return <Sun size={18} className="text-amber-500" />
    if (theme === 'dark') return <Moon size={18} className="text-sky-400" />
    return <Laptop size={18} className="text-indigo-400" />
  }

  return (
    <header
      className={cn(
        'fixed top-0 left-0 right-0 z-30 h-14',
        'flex items-end pb-2 px-4 gap-3',
        transparent
          ? 'bg-transparent'
          : 'glass border-b border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-md',
        'pt-[env(safe-area-inset-top)]'
      )}
      style={{
        height: `calc(3.5rem + env(safe-area-inset-top))`,
        paddingTop: `calc(0.5rem + env(safe-area-inset-top))`,
      }}
    >
      {/* Left: Back button */}
      {showBack ? (
        <button
          onClick={() => router.back()}
          className="w-9 h-9 flex items-center justify-center rounded-full bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 active:scale-95 transition-transform duration-150 shrink-0"
        >
          <ArrowLeft size={20} className="text-gray-700 dark:text-gray-300" />
        </button>
      ) : (
        <div className="w-9 shrink-0" />
      )}

      {/* Center: Title */}
      <div className="flex-1 flex items-center justify-center">
        {title && (
          <h1 className="text-base font-semibold text-gray-800 dark:text-white truncate">{title}</h1>
        )}
      </div>

      {/* Right: Theme Toggle + Notifications */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={toggleTheme}
          className="w-9 h-9 flex items-center justify-center rounded-full bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 active:scale-95 transition-all text-gray-500 shrink-0"
          title="Cycle Theme (Light / Dark / System)"
        >
          {getThemeIcon()}
        </button>
        {rightElement || (
          <NotificationBadge unreadCount={unreadCount} />
        )}
      </div>
    </header>
  )
}
