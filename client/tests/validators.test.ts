import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '../../shared/errorCodes';
import type { PickLine, PickTask } from '../../shared/types';
import {
  DUPLICATE_SCAN_WINDOW_MS,
  isDuplicateScan,
  validateBarcode,
  validateDestCell,
  validateQty,
  validateSourceCell,
} from '../src/domain/validators';

function line(overrides: Partial<PickLine> = {}): PickLine {
  return {
    id: 'line-1',
    taskId: 'task-1',
    seq: 1,
    sku: 'SKU-001',
    barcode: 'BC-1',
    name: 'Товар 1',
    unit: 'шт',
    sourceCell: 'A-01-01-01',
    allowedAltCells: ['A-01-01-02'],
    qtyPlanned: 5,
    qtyPicked: 0,
    status: 'pending',
    ...overrides,
  };
}

function task(overrides: Partial<PickTask> = {}): PickTask {
  return {
    id: 'task-1',
    number: 'PICK-0001',
    status: 'in_progress',
    priority: 1,
    createdAt: '2026-12-08T08:00:00.000Z',
    destCellMode: 'per_line',
    lines: [line()],
    ...overrides,
  };
}

describe('validators', () => {
  it('ШК товара: верный проходит, неверный — E_PRODUCT с ожидаемым ШК', () => {
    expect(validateBarcode(line(), 'BC-1')).toBeNull();
    const error = validateBarcode(line(), 'BC-9');
    expect(error?.code).toBe(ERROR_CODES.E_PRODUCT);
    expect(error?.details.expected).toBe('BC-1');
  });

  it('ячейка-источник: основная и альтернативная проходят, другая — E_SOURCE_CELL', () => {
    expect(validateSourceCell(line(), 'A-01-01-01')).toBeNull();
    expect(validateSourceCell(line(), 'A-01-01-02')).toBeNull();
    const error = validateSourceCell(line(), 'A-99-99-99');
    expect(error?.code).toBe(ERROR_CODES.E_SOURCE_CELL);
    expect(error?.details.expected).toBe('A-01-01-01');
  });

  it('конечная ячейка per_task: только ячейка задания', () => {
    const t = task({ destCellMode: 'per_task', destCell: 'T-01' });
    expect(validateDestCell(t, 'T-01')).toBeNull();
    expect(validateDestCell(t, 'T-02')?.code).toBe(ERROR_CODES.E_DEST_CELL);
  });

  it('конечная ячейка per_line: любая непустая проходит, пустая — E_DEST_CELL', () => {
    const t = task();
    expect(validateDestCell(t, 'T-03')).toBeNull();
    expect(validateDestCell(t, 'любая-ячейка')).toBeNull();
    expect(validateDestCell(t, '')?.code).toBe(ERROR_CODES.E_DEST_CELL);
  });

  it('количество: целое > 0 и ≤ остатка плана', () => {
    expect(validateQty(line(), 5)).toBeNull();
    expect(validateQty(line(), 1)).toBeNull();
    expect(validateQty(line(), 0)?.code).toBe(ERROR_CODES.E_QTY);
    expect(validateQty(line(), -1)?.code).toBe(ERROR_CODES.E_QTY);
    expect(validateQty(line(), 2.5)?.code).toBe(ERROR_CODES.E_QTY);
    expect(validateQty(line(), 6)?.code).toBe(ERROR_CODES.E_QTY);
    expect(validateQty(line({ qtyPicked: 2 }), 3)).toBeNull();
    expect(validateQty(line({ qtyPicked: 2 }), 4)?.code).toBe(ERROR_CODES.E_QTY);
  });

  it('двойной скан: тот же код на том же шаге в окне 800 мс игнорируется', () => {
    const last = { code: 'BC-1', step: 'SCAN_PRODUCT', at: 1000 };
    expect(isDuplicateScan(last, 'BC-1', 'SCAN_PRODUCT', 1000 + DUPLICATE_SCAN_WINDOW_MS - 1)).toBe(true);
    expect(isDuplicateScan(last, 'BC-1', 'SCAN_PRODUCT', 1000 + DUPLICATE_SCAN_WINDOW_MS)).toBe(false);
    expect(isDuplicateScan(last, 'BC-1', 'SCAN_SOURCE_CELL', 1100)).toBe(false);
    expect(isDuplicateScan(last, 'BC-2', 'SCAN_PRODUCT', 1100)).toBe(false);
    expect(isDuplicateScan(null, 'BC-1', 'SCAN_PRODUCT', 1100)).toBe(false);
  });
});