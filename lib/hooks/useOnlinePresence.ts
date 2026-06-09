'use client'

import { useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'

/**
 * Sets the current user's is_online flag to true on mount and false on unmount.
 * Also sets is_online = false before the page unloads (tab close / navigate away).
 *
 * Usage: call this hook once in AppShell (or any top-level client layout component)
 * so it runs on every authenticated page.
 */
export function useOnlinePresence() {
  const userIdRef = useRef<string | null>(null)
  const supabaseRef = useRef(createClient())

  useEffect(() => {
    const supabase = supabaseRef.current
    let isMounted = true

    const setOnline = async (value: boolean) => {
      if (!userIdRef.current) return
      await supabase
        .from('profiles')
        .update({ is_online: value })
        .eq('id', userIdRef.current)
    }

    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || !isMounted) return
      userIdRef.current = user.id
      await setOnline(true)
    }

    init()

    // Mark offline before tab close / page navigation
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        // Use sendBeacon-style fire-and-forget during unload
        setOnline(false)
      } else {
        // Re-mark online when tab becomes visible again
        setOnline(true)
      }
    }

    const handleBeforeUnload = () => {
      setOnline(false)
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      isMounted = false
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('beforeunload', handleBeforeUnload)
      // Mark offline when component unmounts (e.g. during React dev hot reload)
      setOnline(false)
    }
  }, [])
}
