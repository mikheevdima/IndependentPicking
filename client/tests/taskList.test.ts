import { describe, expect, it } from 'vitest';
import type { PickTask } from '../../shared/types';
import { filterTasks, pickNextTask, sortTasks } from '../src/screens/TaskList/taskList';

function task(id: string, overrides: Partial<PickTask> = {}): PickTask {
  return {
    id,
    number: `PICK-${id}`,
    status: 'new',
    priority: 1,
    createdAt: '2026-12-08T08:00:00.000Z',
    destCellMode: 'per_line',
    lines: [],
    ...overrides,
  };
}

describe('логика списка заданий', () => {
  it('sortTasks: приоритет по убыванию, при равенстве — раньше созданный; вход не мутирует', () => {
    const a = task('a', { priority: 1, createdAt: '2026-12-08T08:00:00.000Z' });
    const b = task('b', { priority: 3 });
    const c = task('c', { priority: 3, createdAt: '2026-12-08T07:00:00.000Z' });
    const input = [a, b, c];
    expect(sortTasks(input).map((t) => t.id)).toEqual(['c', 'b', 'a']);
    expect(input.map((t) => t.id)).toEqual(['a', 'b', 'c']);
  });

  it('pickNextTask: новое задание с высшим приоритетом', () => {
    const tasks = [
      task('low', { priority: 1 }),
      task('busy', { priority: 9, status: 'in_progress' }),
      task('high', { priority: 5 }),
    ];
    expect(pickNextTask(tasks)?.id).toBe('high');
  });

  it('pickNextTask: null, когда новых заданий нет', () => {
    expect(pickNextTask([])).toBeNull();
    expect(
      pickNextTask([task('x', { status: 'in_progress' }), task('y', { status: 'done' })]),
    ).toBeNull();
  });

  it('filterTasks: поиск по номеру без учёта регистра, пробелы по краям игнорируются', () => {
    const tasks = [task('0001'), task('0002')];
    expect(filterTasks(tasks, 'pick-0002').map((t) => t.id)).toEqual(['0002']);
    expect(filterTasks(tasks, '  PICK-000  ')).toHaveLength(2);
    expect(filterTasks(tasks, '')).toHaveLength(2);
    expect(filterTasks(tasks, 'нет такого')).toHaveLength(0);
  });
});