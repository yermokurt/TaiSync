'use client'

import { useEffect } from 'react'
import { useConnectivityStore } from './connectivity'
import { processPendingMutations } from './sync'
import { refreshQueueState } from './sync-queue'

export function useSyncCoordinator(userId: string | null) {
  useEffect(() => {
    if (!userId) return
    const sync = () => { void processPendingMutations(userId) }
    const online = () => { useConnectivityStore.getState().setOnline(true); sync() }
    const offline = () => useConnectivityStore.getState().setOnline(false)
    useConnectivityStore.getState().setOnline(navigator.onLine)
    void refreshQueueState(userId)
    if (navigator.onLine) sync()
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => { window.removeEventListener('online', online); window.removeEventListener('offline', offline) }
  }, [userId])
}
