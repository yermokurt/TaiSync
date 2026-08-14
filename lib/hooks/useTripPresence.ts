'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type PresencePayload = { user_id?: string }
const emptyPresence = new Set<string>()

/** One trip-scoped Presence channel. Presence is event-driven and represents
 * sessions, so the returned IDs are deduplicated to people before display. */
export function useTripPresence(tripId: string | null | undefined, userId: string | null | undefined, memberIds: string[]) {
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set())
  const memberKey = useMemo(() => [...memberIds].sort().join(','), [memberIds])

  useEffect(() => {
    if (!tripId || !userId) return
    const supabase = createClient()
    const allowed = new Set(memberKey.split(',').filter(Boolean))
    const channel = supabase.channel(`trip-presence-${tripId}`, { config: { presence: { key: userId } } })
    const sync = () => {
      const state = channel.presenceState<PresencePayload>()
      const unique = new Set<string>()
      Object.values(state).flat().forEach((entry) => { if (entry.user_id && allowed.has(entry.user_id)) unique.add(entry.user_id) })
      setOnlineUserIds(unique)
    }
    channel.on('presence', { event: 'sync' }, sync).subscribe((status) => {
      if (status === 'SUBSCRIBED') void channel.track({ user_id: userId })
    })
    return () => { void supabase.removeChannel(channel) }
  }, [tripId, userId, memberKey])

  return tripId && userId ? onlineUserIds : emptyPresence
}
