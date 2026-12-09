import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PickConfirmation } from '../../shared/types';
import {
  afterFailure,
  BACKOFF_SECONDS,
  dueItems,
  loadQueue,
  MAX_ATTEMPTS,
  newQueuedItem,
  saveQueue,
} from '../src/data/queue';

vi.mock('idb-keyval', () => {
  const store = new Map<string, unknown>();
  return {
    get: vi.fn(async (key: string) => store.get(key)),
    set: vi.fn(async (key: string, value: unknown) => {
      store.set(key, value);
    }),
    __store: store,
  };
});

function confirmation(key: string): PickConfirmation {
  return {
    idempotencyKey: key,
    taskId: 'task-1',
    lineId: 'line-1',
    scannedBarcode: 'BC-1',
    scannedSourceCell: 'A-01-01-01',
    scannedDestCell: 'T-02',
    qty: 5,
    ts: '2026-12-09T08:00:00.000Z',
  };
}

describe('очередь подтверждений', () => {
  beforeEach(async () => {
    const { __store } = (await import('idb-keyval')) as unknown as { __store: Map<string, unknown> };
    __store.clear();
  });

  it('новый элемент: pending, 0 попыток, готов к отправке сразу', () => {
    const item = newQueuedItem('task-1', confirmation('k1'), 1000);
    expect(item.status).toBe('pending');
    expect(item.attempts).toBe(0);
    expect(item.nextAttemptAt).toBe(1000);
    expect(item.idempotencyKey).toBe('k1');
  });

  it('backoff после неудач: 1/3/10/30 с, пятая неудача — attention', () => {
    let item = newQueuedItem('task-1', confirmation('k1'), 0);
    const delays: number[] = [];
    for (let i = 0; i < MAX_ATTEMPTS - 1; i += 1) {
      const now = item.nextAttemptAt;
      item = afterFailure(item, now, 'сеть');
      delays.push(item.nextAttemptAt - now);
      expect(item.status).toBe('pending');
    }
    expect(delays).toEqual(BACKOFF_SECONDS.map((s) => s * 1000));
    item = afterFailure(item, item.nextAttemptAt, 'сеть');
    expect(item.attempts).toBe(MAX_ATTEMPTS);
    expect(item.status).toBe('attention');
    expect(item.lastError).toBe('сеть');
  });

  it('dueItems: только pending с наступившим временем, порядок FIFO сохраняется', () => {
    const a = newQueuedItem('task-1', confirmation('a'), 0);
    const b = { ...newQueuedItem('task-1', confirmation('b'), 0), nextAttemptAt: 5000 };
    const c = { ...newQueuedItem('task-1', confirmation('c'), 0), status: 'attention' as const };
    expect(dueItems([a, b, c], 1000).map((i) => i.idempotencyKey)).toEqual(['a']);
    expect(dueItems([a, b, c], 6000).map((i) => i.idempotencyKey)).toEqual(['a', 'b']);
  });

  it('персистентность: saveQueue/loadQueue переживают «перезапуск»', async () => {
    expect(await loadQueue()).toEqual([]);
    const items = [
      newQueuedItem('task-1', confirmation('a'), 0),
      newQueuedItem('task-2', confirmation('b'), 0),
    ];
    await saveQueue(items);
    expect(await loadQueue()).toEqual(items);
    await saveQueue([items[1]]);
    expect((await loadQueue()).map((i) => i.idempotencyKey)).toEqual(['b']);
  });
});