import { get, set } from 'idb-keyval';
import type { PickConfirmation } from '../../../shared/types';

export const BACKOFF_SECONDS = [1, 3, 10, 30] as const;
export const MAX_ATTEMPTS = 5;

const QUEUE_KEY = 'picking.queue';

export interface QueuedConfirmation {
  idempotencyKey: string;
  taskId: string;
  confirmation: PickConfirmation;
  attempts: number;
  nextAttemptAt: number;
  status: 'pending' | 'attention';
  createdAt: string;
  lastError?: string;
}

export function newQueuedItem(
  taskId: string,
  confirmation: PickConfirmation,
  now: number,
): QueuedConfirmation {
  return {
    idempotencyKey: confirmation.idempotencyKey,
    taskId,
    confirmation,
    attempts: 0,
    nextAttemptAt: now,
    status: 'pending',
    createdAt: new Date(now).toISOString(),
  };
}

export function afterFailure(
  item: QueuedConfirmation,
  now: number,
  error: string,
): QueuedConfirmation {
  const attempts = item.attempts + 1;
  if (attempts >= MAX_ATTEMPTS) {
    return { ...item, attempts, status: 'attention', lastError: error };
  }
  const delay = BACKOFF_SECONDS[Math.min(attempts - 1, BACKOFF_SECONDS.length - 1)] * 1000;
  return { ...item, attempts, nextAttemptAt: now + delay, lastError: error };
}

export function dueItems(items: QueuedConfirmation[], now: number): QueuedConfirmation[] {
  return items.filter((i) => i.status === 'pending' && i.nextAttemptAt <= now);
}

export async function loadQueue(): Promise<QueuedConfirmation[]> {
  return (await get<QueuedConfirmation[]>(QUEUE_KEY)) ?? [];
}

export async function saveQueue(items: QueuedConfirmation[]): Promise<void> {
  await set(QUEUE_KEY, items);
}