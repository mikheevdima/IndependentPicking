import { describe, expect, it } from 'vitest';
import type { PickTask } from '../../shared/types';
import { initialPickState, pickReducer } from '../src/domain/pickMachine';
import { buildStepperItems } from '../src/screens/PickWindow/stepperItems';

function task(overrides: Partial<PickTask> = {}): PickTask {
  return {
    id: 'task-1',
    number: 'PICK-0001',
    status: 'in_progress',
    priority: 1,
    createdAt: '2026-12-08T08:00:00.000Z',
    destCellMode: 'per_line',
    lines: [
      {
        id: 'line-1',
        taskId: 'task-1',
        seq: 1,
        sku: 'SKU-1',
        barcode: 'BC-1',
        name: 'Товар 1',
        unit: 'шт',
        sourceCell: 'A-01-01-01',
        allowedAltCells: [],
        qtyPlanned: 5,
        qtyPicked: 0,
        status: 'pending',
      },
    ],
    ...overrides,
  };
}

describe('buildStepperItems', () => {
  it('per_line product_first: текущий шаг выделен, предыдущие закрыты', () => {
    let state = pickReducer(initialPickState(), { type: 'TASK_LOADED', task: task() });
    let items = buildStepperItems(state);
    expect(items.map((i) => i.state)).toEqual(['current', 'pending', 'pending', 'pending']);
    state = pickReducer(state, { type: 'SCAN', code: 'BC-1', now: 1000, commitKey: 'k' });
    items = buildStepperItems(state);
    expect(items.map((i) => i.state)).toEqual(['done', 'current', 'pending', 'pending']);
    expect(items.map((i) => i.key)).toEqual([
      'SCAN_PRODUCT',
      'SCAN_SOURCE_CELL',
      'ENTER_QTY',
      'SCAN_DEST_CELL',
    ]);
  });

  it('cell_first: порядок первых двух шагов меняется', () => {
    const state = pickReducer(initialPickState('cell_first'), {
      type: 'TASK_LOADED',
      task: task(),
    });
    expect(buildStepperItems(state).map((i) => i.key)).toEqual([
      'SCAN_SOURCE_CELL',
      'SCAN_PRODUCT',
      'ENTER_QTY',
      'SCAN_DEST_CELL',
    ]);
  });

  it('per_task: размещение отдельным пунктом, скан задания делает его закрытым', () => {
    let state = pickReducer(initialPickState(), {
      type: 'TASK_LOADED',
      task: task({ destCellMode: 'per_task', destCell: 'T-01' }),
    });
    let items = buildStepperItems(state);
    expect(items).toHaveLength(4);
    expect(items[3]).toMatchObject({ key: 'SCAN_DEST_CELL', state: 'current' });
    state = pickReducer(state, { type: 'SCAN', code: 'T-01', now: 1000, commitKey: 'k' });
    items = buildStepperItems(state);
    expect(items[3].state).toBe('done');
    expect(items[0].state).toBe('current');
  });

  it('COMMIT: все шаги закрыты', () => {
    let state = pickReducer(initialPickState(), { type: 'TASK_LOADED', task: task() });
    state = pickReducer(state, { type: 'SCAN', code: 'BC-1', now: 1000, commitKey: 'k' });
    state = pickReducer(state, { type: 'SCAN', code: 'A-01-01-01', now: 2000, commitKey: 'k' });
    state = pickReducer(state, { type: 'CONFIRM_QTY', qty: 5, commitKey: 'k' });
    state = pickReducer(state, { type: 'SCAN', code: 'T-02', now: 3000, commitKey: 'k' });
    expect(buildStepperItems(state).every((i) => i.state === 'done')).toBe(true);
  });
});