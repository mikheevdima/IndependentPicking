import type { PickTask } from '../../../../shared/types';

export function sortTasks(tasks: PickTask[]): PickTask[] {
  return [...tasks].sort(
    (a, b) => b.priority - a.priority || a.createdAt.localeCompare(b.createdAt),
  );
}

export function pickNextTask(tasks: PickTask[]): PickTask | null {
  return sortTasks(tasks).find((t) => t.status === 'new') ?? null;
}

export function filterTasks(tasks: PickTask[], query: string): PickTask[] {
  const q = query.trim().toLowerCase();
  if (!q) return tasks;
  return tasks.filter((t) => t.number.toLowerCase().includes(q));
}