import * as Network from 'expo-network';
import { getPendingEvents, markEventsAsSynced, purgeSyncedEvents } from '../db/database';
import { SYNC_CONFIG } from '../constants/app';

const SYNC_ENDPOINT = process.env.EXPO_PUBLIC_SYNC_ENDPOINT || '';

async function mockAwsSync(events) {
  if (SYNC_ENDPOINT) {
    const response = await fetch(SYNC_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events }),
    });
    if (!response.ok) {
      return { ok: false, syncedIds: [] };
    }
    return { ok: true, syncedIds: events.map((e) => e.id) };
  }

  await new Promise((resolve) => setTimeout(resolve, 350));
  return {
    ok: true,
    syncedIds: events.map((e) => e.id),
  };
}

export async function syncPendingEvents() {
  const state = await Network.getNetworkStateAsync();
  if (!state.isConnected) {
    return { ok: false, reason: 'offline', syncedCount: 0 };
  }

  const pending = await getPendingEvents(SYNC_CONFIG.BATCH_SIZE);
  if (!pending.length) {
    return { ok: true, reason: 'no_pending_events', syncedCount: 0 };
  }

  const result = await mockAwsSync(pending);
  if (!result.ok) {
    return { ok: false, reason: 'remote_sync_failed', syncedCount: 0 };
  }

  await markEventsAsSynced(result.syncedIds);
  if (SYNC_CONFIG.PURGE_AFTER_SUCCESS) {
    await purgeSyncedEvents();
  }

  return { ok: true, reason: 'synced', syncedCount: result.syncedIds.length };
}
