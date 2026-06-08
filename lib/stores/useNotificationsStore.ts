'use client'

import { create } from 'zustand'
import { createClient } from '@/lib/supabase/client'
import type { Notification } from '@/lib/types'

interface NotificationsState {
  notifications: Notification[]
  unreadCount: number
  isLoading: boolean
  fetchNotifications: () => Promise<void>
  markAsRead: (id: string) => Promise<void>
  markAllAsRead: (tripId: string) => Promise<void>
  subscribeToChanges: (userId: string) => () => void
}

export const useNotificationsStore = create<NotificationsState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isLoading: false,

  fetchNotifications: async () => {
    set({ isLoading: true })
    const supabase = createClient()

    const { data, error } = await supabase
      .from('notifications')
      .select('*, created_by_profile:profiles!notifications_created_by_fkey(*)')
      .order('created_at', { ascending: false })
      .limit(50)

    if (!error && data) {
      const unreadCount = data.filter((n) => !n.read).length
      set({ notifications: data, unreadCount, isLoading: false })
    } else {
      set({ isLoading: false })
    }
  },

  markAsRead: async (id) => {
    const supabase = createClient()
    await supabase.from('notifications').update({ read: true }).eq('id', id)
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
      unreadCount: Math.max(0, state.unreadCount - 1),
    }))
  },

  markAllAsRead: async (tripId) => {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', user.id)
      .eq('trip_id', tripId)
      .eq('read', false)

    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, read: true })),
      unreadCount: 0,
    }))
  },

  subscribeToChanges: (userId) => {
    const supabase = createClient()
    const channel = supabase
      .channel(`notifications-realtime-${userId}-${Math.random().toString(36).substring(7)}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          set((state) => ({
            notifications: [payload.new as Notification, ...state.notifications],
            unreadCount: state.unreadCount + 1,
          }))
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  },
}))
