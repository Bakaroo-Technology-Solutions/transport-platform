import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { driverPortalApi, type DriverRideAction } from '@api/driverPortalApi';
import { createIdempotencyKey } from '@utils/idempotencyKey';

export interface QueueOwner { tenantId: string; userId: number }
interface QueuedAction extends QueueOwner {
  id: string; rideId: number; action: DriverRideAction; queuedAt: string;
  expectedStatus: string; retryCount?: number; nextRetryAt?: string | null;
  failed?: boolean; error?: string;
}
interface QueuedActionConflict extends QueueOwner {
  id: string; rideId: number; action: DriverRideAction; expectedStatus: string;
  currentStatus: string; detectedAt: string;
}
interface DrainResult { success: number; failed: number; conflicts: number }
interface OfflineQueueState {
  queue: QueuedAction[]; conflicts: QueuedActionConflict[];
  enqueue: (rideId: number, action: DriverRideAction, owner: QueueOwner, expectedStatus: string) => string;
  drain: (owner: QueueOwner) => Promise<DrainResult>;
  retry: (id: string) => void;
  cancelTripActions: (rideId: number, owner: QueueOwner) => void;
  dismissConflict: (id: string) => void;
  retainOwner: (owner: QueueOwner) => void;
  pause: () => void;
  clear: () => void;
}
let draining: Promise<DrainResult> | null = null;
let generation = 0;
const owns = (item: QueueOwner, owner: QueueOwner) => item.tenantId === owner.tenantId && item.userId === owner.userId;

export const useOfflineQueue = create<OfflineQueueState>()(persist((set, get) => ({
  queue: [], conflicts: [],
  enqueue(rideId, action, owner, expectedStatus) {
    const duplicate = get().queue.find(item => item.rideId === rideId && owns(item, owner)
      && item.action === action && item.expectedStatus === expectedStatus);
    if (duplicate) return duplicate.id;
    const id = createIdempotencyKey('driver-action');
    set(state => ({ queue: [...state.queue, { id, rideId, action, ...owner, expectedStatus,
      queuedAt: new Date().toISOString(), retryCount: 0 }] }));
    return id;
  },
  drain(owner) {
    if (draining) return draining;
    const epoch = generation;
    draining = (async () => {
      const result = { success: 0, failed: 0, conflicts: 0 };
      const blocked = new Set(get().conflicts.filter(item => owns(item, owner)).map(item => item.rideId));
      for (const item of get().queue) {
        if (epoch !== generation) break;
        if (!owns(item, owner) || blocked.has(item.rideId)) continue;
        if (item.failed || (item.nextRetryAt && Date.parse(item.nextRetryAt) > Date.now())) { blocked.add(item.rideId); continue; }
        try {
          // Replay first: the server resolves a committed idempotency key before checking the transition.
          await driverPortalApi.postRideAction(item.rideId, item.action, item.id, item.expectedStatus, item.queuedAt);
          if (epoch !== generation) break;
          result.success++;
          set(state => ({ queue: state.queue.filter(entry => entry.id !== item.id) }));
        } catch (error) {
          if (epoch !== generation) break;
          blocked.add(item.rideId);
          const status = (error as { response?: { status?: number } }).response?.status;
          const authAction = (error as { response?: { data?: { error?: { details?: { authAction?: string } } } } })
            .response?.data?.error?.details?.authAction;
          if (status === 403 && authAction === 'ACCEPT_LEGAL_TERMS') {
            get().pause();
            break;
          }
          if (status === 409) {
            let currentStatus = 'CHANGED';
            try { currentStatus = (await driverPortalApi.getRide(item.rideId)).status; } catch { /* retain actionable conflict */ }
            if (epoch !== generation) break;
            result.conflicts++;
            set(state => ({ queue: state.queue.filter(entry => entry.id !== item.id),
              conflicts: [...state.conflicts.filter(entry => entry.id !== item.id), { ...item, currentStatus, detectedAt: new Date().toISOString() }] }));
          } else {
            result.failed++;
            const retryCount = (item.retryCount ?? 0) + 1;
            const failed = retryCount >= 3 || (status != null && status >= 400 && status < 500 && ![408, 429].includes(status));
            set(state => ({ queue: state.queue.map(entry => entry.id === item.id ? { ...entry, retryCount, failed,
              error: failed ? 'Action needs attention. Check the trip, then retry or contact dispatch.' : 'Waiting to retry connection.',
              nextRetryAt: failed ? null : new Date(Date.now() + (retryCount === 1 ? 60_000 : 300_000)).toISOString() } : entry) }));
          }
        }
      }
      return result;
    })().finally(() => { draining = null; });
    return draining;
  },
  cancelTripActions(rideId, owner) { generation++; set(state => ({
    queue: state.queue.filter(item => item.rideId !== rideId || !owns(item, owner)),
    conflicts: state.conflicts.filter(item => item.rideId !== rideId || !owns(item, owner)),
  })); },
  retry(id) { set(state => ({ queue: state.queue.map(item => item.id === id ? { ...item, failed: false, retryCount: 0, nextRetryAt: null, error: undefined } : item) })); },
  dismissConflict(id) { set(state => ({ conflicts: state.conflicts.filter(item => item.id !== id) })); },
  retainOwner(owner) { generation++; set(state => ({ queue: state.queue.filter(item => owns(item, owner)), conflicts: state.conflicts.filter(item => owns(item, owner)) })); },
  pause() { generation++; },
  clear() { generation++; set({ queue: [], conflicts: [] }); },
}), { name: 'offline-queue', storage: createJSONStorage(() => AsyncStorage) }));

const resultingStatus: Record<string, string> = {
  'driver-en-route': 'DRIVER_EN_ROUTE', arrived: 'ARRIVED', 'picked-up': 'PICKED_UP',
  'dropped-off': 'DROPPED_OFF', complete: 'COMPLETED', 'no-show': 'RIDER_NO_SHOW', failed: 'FAILED',
};
/** Local pending milestones are separate from the authoritative server record. */
export function pendingTripStatus(serverStatus: string, rideId: number, owner: QueueOwner, queue: QueuedAction[]) {
  return queue.filter(item => item.rideId === rideId && owns(item, owner))
    .reduce((status, item) => item.expectedStatus === status ? resultingStatus[item.action] ?? status : status, serverStatus);
}
