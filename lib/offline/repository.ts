'use client'

import { getOfflineDb, snapshotKey, type OfflineEntityType } from './db'

export async function readSnapshot<T>(userId: string, tripId: string, entityType: OfflineEntityType): Promise<T | null> {
  const db = await getOfflineDb()
  return (await db.get('snapshots', snapshotKey(userId, tripId, entityType)))?.data as T | null ?? null
}

export async function writeSnapshot<T>(userId: string, tripId: string, entityType: OfflineEntityType, data: T) {
  const db = await getOfflineDb()
  const updatedAt = new Date().toISOString()
  await db.put('snapshots', { key: snapshotKey(userId, tripId, entityType), userId, tripId, entityType, data, updatedAt })
  await db.put('metadata', { key: `sync:${snapshotKey(userId, tripId, entityType)}`, value: updatedAt, updatedAt })
  return updatedAt
}

export async function readSyncTime(userId: string, tripId: string, entityType: OfflineEntityType) {
  const db = await getOfflineDb()
  return (await db.get('metadata', `sync:${snapshotKey(userId, tripId, entityType)}`))?.value as string | undefined
}

export async function rememberTripContext(userId: string, tripId: string) {
  const db = await getOfflineDb()
  await db.put('metadata', { key: `trip-context:${userId}`, value: tripId, updatedAt: new Date().toISOString() })
}

export async function readTripContext(userId: string) {
  const db = await getOfflineDb()
  return (await db.get('metadata', `trip-context:${userId}`))?.value as string | undefined
}

export async function hasImportedBatch(userId: string, tripId: string, batchId: string) {
  const db = await getOfflineDb()
  return Boolean(await db.get('metadata', `import:${userId}:${tripId}:${batchId}`))
}

export async function markImportedBatch(userId: string, tripId: string, batchId: string) {
  const db = await getOfflineDb()
  await db.put('metadata', { key: `import:${userId}:${tripId}:${batchId}`, value: true, updatedAt: new Date().toISOString() })
}
