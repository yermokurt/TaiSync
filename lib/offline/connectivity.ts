'use client'

import { create } from 'zustand'

export type ConnectivityStatus = 'online' | 'offline' | 'syncing' | 'pending_changes' | 'sync_error'

interface ConnectivityState {
  status: ConnectivityStatus
  pendingCount: number
  lastError: string | null
  setOnline: (online: boolean) => void
  setSyncing: () => void
  setPending: (count: number) => void
  setError: (message: string) => void
}

export const useConnectivityStore = create<ConnectivityState>((set) => ({
  // This value must be identical during SSR and the first browser render.
  // Browser connectivity is applied after mount by the sync coordinator.
  status: 'online',
  pendingCount: 0,
  lastError: null,
  setOnline: (online) => set((state) => ({ status: online ? (state.pendingCount ? 'pending_changes' : 'online') : 'offline', lastError: online ? state.lastError : null })),
  setSyncing: () => set({ status: 'syncing', lastError: null }),
  setPending: (pendingCount) => set((state) => ({ pendingCount, status: pendingCount ? (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'pending_changes') : 'online', lastError: pendingCount ? state.lastError : null })),
  setError: (lastError) => set((state) => ({ status: state.pendingCount ? 'sync_error' : 'online', lastError })),
}))

export const canAttemptNetwork = () => typeof navigator === 'undefined' || navigator.onLine
