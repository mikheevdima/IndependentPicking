import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { PickConfirmation } from '../../../shared/types';
import { useOnline } from '../hooks/useOnline';
import { cacheTask } from './cache';
import { logEvent } from './log';
import {
  afterFailure,
  dueItems,
  loadQueue,
  newQueuedItem,
  saveQueue,
  type QueuedConfirmation,
} from './queue';
import type { DataSource } from './DataSource';

const SYNC_TICK_MS = 500;

export interface QueueContextValue {
  items: QueuedConfirmation[];
  pendingCount: number;
  attentionCount: number;
  taskPendingCount: (taskId: string) => number;
  enqueue: (taskId: string, confirmation: PickConfirmation) => void;
  retryNow: (idempotencyKey: string) => void;
  remove: (idempotencyKey: string) => void;
}

const QueueContext = createContext<QueueContextValue | null>(null);

export function QueueProvider({ ds, children }: { ds: DataSource; children: ReactNode }) {
  const [items, setItems] = useState<QueuedConfirmation[]>([]);
  const itemsRef = useRef<QueuedConfirmation[]>(items);
  const inFlight = useRef(false);
  const online = useOnline();
  const onlineRef = useRef(online);
  onlineRef.current = online;

  useEffect(() => {
    void loadQueue().then((stored) => {
      itemsRef.current = stored;
      setItems(stored);
    });
  }, []);

  const persist = useCallback((next: QueuedConfirmation[]) => {
    itemsRef.current = next;
    setItems(next);
    void saveQueue(next);
  }, []);

  const enqueue = useCallback(
    (taskId: string, confirmation: PickConfirmation) => {
      const item = newQueuedItem(taskId, confirmation, Date.now());
      persist([...itemsRef.current, item]);
      logEvent('sync', 'queued', { key: item.idempotencyKey, taskId });
    },
    [persist],
  );

  const retryNow = useCallback(
    (idempotencyKey: string) => {
      persist(
        itemsRef.current.map((i) =>
          i.idempotencyKey === idempotencyKey
            ? { ...i, status: 'pending', attempts: 0, nextAttemptAt: Date.now(), lastError: undefined }
            : i,
        ),
      );
      logEvent('sync', 'manual retry', { key: idempotencyKey });
    },
    [persist],
  );

  const remove = useCallback(
    (idempotencyKey: string) => {
      persist(itemsRef.current.filter((i) => i.idempotencyKey !== idempotencyKey));
      logEvent('sync', 'removed', { key: idempotencyKey });
    },
    [persist],
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (inFlight.current || !onlineRef.current) return;
      const item = dueItems(itemsRef.current, Date.now())[0];
      if (!item) return;
      inFlight.current = true;
      void (async () => {
        try {
          const result = await ds.confirm(item.taskId, item.confirmation);
          logEvent('sync', 'confirmed', { key: item.idempotencyKey });
          void cacheTask(result.task);
          persist(itemsRef.current.filter((i) => i.idempotencyKey !== item.idempotencyKey));
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          const next = afterFailure(item, Date.now(), message);
          logEvent(next.status === 'attention' ? 'error' : 'sync', 'sync failure', {
            key: item.idempotencyKey,
            attempts: next.attempts,
            attention: next.status === 'attention',
          });
          persist(
            itemsRef.current.map((i) => (i.idempotencyKey === item.idempotencyKey ? next : i)),
          );
        } finally {
          inFlight.current = false;
        }
      })();
    }, SYNC_TICK_MS);
    return () => window.clearInterval(timer);
  }, [ds, persist]);

  const value: QueueContextValue = {
    items,
    pendingCount: items.filter((i) => i.status === 'pending').length,
    attentionCount: items.filter((i) => i.status === 'attention').length,
    taskPendingCount: (taskId) =>
      items.filter((i) => i.taskId === taskId && i.status === 'pending').length,
    enqueue,
    retryNow,
    remove,
  };

  return <QueueContext.Provider value={value}>{children}</QueueContext.Provider>;
}

export function useQueue(): QueueContextValue {
  const ctx = useContext(QueueContext);
  if (!ctx) throw new Error('useQueue вне QueueProvider');
  return ctx;
}