import { get, set } from 'idb-keyval';
import type { PickTask } from '../../../shared/types';

const TASKS_KEY = 'picking.cache.tasks';
const taskKey = (id: string) => `picking.cache.task.${id}`;

export async function cacheTasks(tasks: PickTask[]): Promise<void> {
  await set(TASKS_KEY, tasks);
}

export async function readCachedTasks(): Promise<PickTask[] | null> {
  return (await get<PickTask[]>(TASKS_KEY)) ?? null;
}

export async function cacheTask(task: PickTask): Promise<void> {
  await set(taskKey(task.id), task);
}

export async function readCachedTask(id: string): Promise<PickTask | null> {
  return (await get<PickTask>(taskKey(id))) ?? null;
}