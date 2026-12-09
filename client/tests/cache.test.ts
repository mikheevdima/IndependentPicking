import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PickTask } from '../../shared/types';
import { cacheTask, cacheTasks, readCachedTask, readCachedTasks } from '../src/data/cache';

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

function task(id: string): PickTask {
  return {
    id,
    number: `PICK-${id}`,
    status: 'in_progress',
    priority: 1,
    createdAt: '2026-12-09T08:00:00.000Z',
    destCellMode: 'per_line',
    lines: [],
  };
}

describe('кэш чтений', () => {
  beforeEach(async () => {
    const { __store } = (await import('idb-keyval')) as unknown as { __store: Map<string, unknown> };
    __store.clear();
  });

  it('список заданий: пусто → null, после записи читается', async () => {
    expect(await readCachedTasks()).toBeNull();
    const tasks = [task('a'), task('b')];
    await cacheTasks(tasks);
    expect(await readCachedTasks()).toEqual(tasks);
  });

  it('активное задание: кэш по id, обновление перезаписывает', async () => {
    expect(await readCachedTask('a')).toBeNull();
    await cacheTask(task('a'));
    expect((await readCachedTask('a'))?.id).toBe('a');
    const updated = { ...task('a'), status: 'done' as const };
    await cacheTask(updated);
    expect((await readCachedTask('a'))?.status).toBe('done');
    expect(await readCachedTask('b')).toBeNull();
  });
});