'use client'

import { getOfflineDb, type PendingMutation } from './db'
import { useConnectivityStore } from './connectivity'

const newId = () => typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`

export async function queueMutation(mutation: Omit<PendingMutation, 'id' | 'createdAt' | 'attemptCount' | 'lastAttemptAt' | 'nextAttemptAt' | 'lastError' | 'status'>) {
  const item: PendingMutation = { ...mutation, id: newId(), createdAt: new Date().toISOString(), attemptCount: 0, lastAttemptAt: null, nextAttemptAt: null, lastError: null, status: 'pending' }
  const db = await getOfflineDb()
  await db.put('mutations', item)
  await refreshQueueState()
  return item
}

export async function listPendingMutations(userId: string) {
  const db = await getOfflineDb()
  return (await db.getAllFromIndex('mutations', 'byUser', userId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export async function removeMutation(id: string) {
  const db = await getOfflineDb()
  await db.delete('mutations', id)
}

export async function recordMutationFailure(item: PendingMutation, error: string) {
  const db = await getOfflineDb()
  const attemptCount = item.attemptCount + 1
  // No polling: the next connectivity/manual action is allowed to retry after bounded backoff.
  const delayMs = Math.min(15 * 60_000, 1_000 * 2 ** Math.min(attemptCount, 8))
  await db.put('mutations', { ...item, attemptCount, lastAttemptAt: new Date().toISOString(), nextAttemptAt: new Date(Date.now() + delayMs).toISOString(), lastError: error, status: 'failed' })
}

export async function retryFailedMutations(userId: string) {
  const db = await getOfflineDb()
  const items = await listPendingMutations(userId)
  await Promise.all(items.filter((item) => item.status === 'failed').map((item) => db.put('mutations', { ...item, status: 'pending', nextAttemptAt: null })))
  await refreshQueueState(userId)
}

export async function refreshQueueState(userId?: string) {
  const db = await getOfflineDb()
  const count = userId ? (await db.getAllFromIndex('mutations', 'byUser', userId)).length : (await db.count('mutations'))
  useConnectivityStore.getState().setPending(count)
  return count
}
