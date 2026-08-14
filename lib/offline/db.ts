'use client'

import { openDB, type DBSchema } from 'idb'

export type OfflineEntityType =
  | 'itinerary'
  | 'places'
  | 'expenses'
  | 'notes'
  | 'packing'
  | 'travel_information'
  | 'meetup_points'
  | 'member_locations'
  | 'members'
  | 'exchange_rate'

export type PendingEntityType = 'itinerary_activity' | 'itinerary_batch' | 'itinerary_replace' | 'place'
export type PendingOperation = 'create' | 'update' | 'delete' | 'batch' | 'replace'

export interface OfflineSnapshot<T = unknown> {
  key: string
  userId: string
  tripId: string
  entityType: OfflineEntityType
  data: T
  updatedAt: string
}

export interface PendingMutation {
  id: string
  userId: string
  tripId: string
  entityType: PendingEntityType
  entityId: string
  operation: PendingOperation
  payload: Record<string, unknown>
  createdAt: string
  attemptCount: number
  lastAttemptAt: string | null
  nextAttemptAt: string | null
  lastError: string | null
  status: 'pending' | 'failed'
}

interface TaiSyncOfflineSchema extends DBSchema {
  snapshots: {
    key: string
    value: OfflineSnapshot
  }
  mutations: {
    key: string
    value: PendingMutation
    indexes: { byUser: string; byTrip: string; byStatus: string }
  }
  metadata: {
    key: string
    value: { key: string; value: unknown; updatedAt: string }
  }
}

const DB_NAME = 'taisync-offline'
const DB_VERSION = 1

export const snapshotKey = (userId: string, tripId: string, entityType: OfflineEntityType) =>
  `${userId}:${tripId}:${entityType}`

export async function getOfflineDb() {
  return openDB<TaiSyncOfflineSchema>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'key' })
      if (!db.objectStoreNames.contains('mutations')) {
        const store = db.createObjectStore('mutations', { keyPath: 'id' })
        store.createIndex('byUser', 'userId')
        store.createIndex('byTrip', 'tripId')
        store.createIndex('byStatus', 'status')
      }
      if (!db.objectStoreNames.contains('metadata')) db.createObjectStore('metadata', { keyPath: 'key' })
    },
  })
}
