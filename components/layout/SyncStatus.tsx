'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { CloudOff, RefreshCw } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useConnectivityStore } from '@/lib/offline/connectivity'
import { useSyncCoordinator } from '@/lib/offline/use-sync-coordinator'
import { processPendingMutations } from '@/lib/offline/sync'

export default function SyncStatus() {
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  )
  const [userId, setUserId] = useState<string | null>(null)
  const { status, pendingCount } = useConnectivityStore()
  useSyncCoordinator(userId)
  useEffect(() => {
    const client = createClient()
    void client.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null))
  }, [])
  // Keep the SSR and first client render identical; connectivity and IndexedDB
  // queue state are only meaningful after browser hydration.
  if (!mounted || (status === 'online' && !pendingCount)) return null
  const offline = status === 'offline'
  const label = offline ? 'Offline · changes stay on this device' : status === 'syncing' ? 'Syncing changes…' : status === 'sync_error' ? `${pendingCount} change${pendingCount === 1 ? '' : 's'} waiting · Retry` : `${pendingCount} change${pendingCount === 1 ? '' : 's'} waiting to sync`
  return <button onClick={() => userId && void processPendingMutations(userId, true)} className="fixed z-50 bottom-[5.5rem] lg:bottom-5 left-1/2 -translate-x-1/2 max-w-[calc(100vw-2rem)] rounded-full border border-white/10 bg-slate-950/90 backdrop-blur-xl px-3 py-2 text-[11px] font-semibold text-slate-200 shadow-xl flex gap-2 items-center"><>{offline ? <CloudOff size={13} className="text-amber-300 shrink-0" /> : <RefreshCw size={13} className="text-cyan-300 shrink-0" />}</><span className="truncate">{label}</span></button>
}
