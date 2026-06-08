'use client'

import Link from 'next/link'
import { Bell } from 'lucide-react'
import { useNotificationsStore } from '@/lib/stores/useNotificationsStore'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'

interface NotificationBadgeProps {
  unreadCount: number
}

export default function NotificationBadge({ unreadCount }: NotificationBadgeProps) {
  const router = useRouter()

  return (
    <button
      onClick={() => router.push('/notifications')}
      className="relative w-9 h-9 flex items-center justify-center rounded-full bg-black/5 hover:bg-black/10 active:bg-black/15 transition-colors shrink-0"
    >
      <Bell size={18} className="text-gray-700" />
      {unreadCount > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1 shadow-sm">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  )
}
