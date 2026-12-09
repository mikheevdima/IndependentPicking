import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '../../shared/errorCodes';
import type { PickLine, PickTask } from '../../shared/types';
import type { ConfirmResult } from '../src/data/DataSource';
import {
  currentLine,
  initialPickState,
  pickReducer,
  type PickState,
  type ScanOrder,
} from '../src/domain/pickMachine';

function line(seq: number, overrides: Partial<PickLine> = {}): PickLine {
  return {
    id: `line-${seq}`,
    taskId: 'task-1',
    seq,
    sku: `SKU-${seq}`,
    barcode: `BC-${seq}`,
    name: `Товар ${seq}`,
    unit: 'шт',
    sourceCell: `A-01-01-0${seq}`,
    allowedAltCells: [],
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
    lines: [line(1), line(2)],
    ...overrides,
  };
}

function loaded(t: PickTask = task(), scanOrder: ScanOrder = 'product_first'): PickState {
  return pickReducer(initialPickState(scanOrder), { type: 'TASK_LOADED', task: t });
}

function scan(state: PickState, code: string, now = 1000): PickState {
  return pickReducer(state, { type: 'SCAN', code, now, commitKey: 'key-1' });
}

function confirmQty(state: PickState, qty: number): PickState {
  return pickReducer(state, { type: 'CONFIRM_QTY', qty, commitKey: 'key-1' });
}

function commitOk(state: PickState, nextLineId: string | null): PickState {
  const t = state.task!;
  const closed = t.lines.map((l) =>
    l.id === state.lineId ? { ...l, status: 'picked' as const, qtyPicked: state.qty ?? 0 } : l,
  );
  const result: ConfirmResult = {
    line: closed.find((l) => l.id === state.lineId)!,
    task: { ...t, lines: closed },
    nextLineId,
  };
  return pickReducer(state, { type: 'COMMIT_OK', result });
}

describe('pickMachine', () => {
  it('per_line: загрузка открывает первую незакрытую строку на шаге товара', () => {
    const state = loaded(task({ lines: [line(1, { status: 'picked' }), line(2), line(3)] }));
    expect(state.lineId).toBe('line-2');
    expect(state.step).toBe('SCAN_PRODUCT');
  });

  it('все строки закрыты → TASK_DONE', () => {
    const state = loaded(task({ lines: [line(1, { status: 'picked' }), line(2, { status: 'skipped' })] }));
    expect(state.step).toBe('TASK_DONE');
  });

  it('per_task: сначала скан конечной ячейки задания, затем первая строка', () => {
    let state = loaded(task({ destCellMode: 'per_task', destCell: 'T-01' }));
    expect(state.step).toBe('SCAN_DEST_CELL');
    expect(state.lineId).toBeNull();
    state = scan(state, 'T-99');
    expect(state.error?.code).toBe(ERROR_CODES.E_DEST_CELL);
    expect(state.lineId).toBeNull();
    state = scan(state, 'T-01', 2000);
    expect(state.scannedDestCell).toBe('T-01');
    expect(state.lineId).toBe('line-1');
    expect(state.step).toBe('SCAN_PRODUCT');
  });

  it('happy path per_line: товар → ячейка → количество → конечная ячейка → COMMIT', () => {
    let state = loaded();
    state = scan(state, 'BC-1');
    expect(state.step).toBe('SCAN_SOURCE_CELL');
    state = scan(state, 'A-01-01-01', 2000);
    expect(state.step).toBe('ENTER_QTY');
    state = confirmQty(state, 5);
    expect(state.step).toBe('SCAN_DEST_CELL');
    state = scan(state, 'T-02', 3000);
    expect(state.step).toBe('COMMIT');
    expect(state.idempotencyKey).toBe('key-1');
    expect(state.commitAttempt).toBe(1);
    expect(state.scannedBarcode).toBe('BC-1');
    expect(state.scannedSourceCell).toBe('A-01-01-01');
    expect(state.scannedDestCell).toBe('T-02');
    expect(state.qty).toBe(5);
  });

  it('неверный товар: E_PRODUCT, шаг не меняется; затем верный скан проходит', () => {
    let state = loaded();
    state = scan(state, 'BC-9');
    expect(state.error?.code).toBe(ERROR_CODES.E_PRODUCT);
    expect(state.step).toBe('SCAN_PRODUCT');
    state = scan(state, 'BC-1', 2000);
    expect(state.error).toBeNull();
    expect(state.step).toBe('SCAN_SOURCE_CELL');
  });

  it('неверная ячейка блокирует; альтернативная проходит', () => {
    const t = task({ lines: [line(1, { allowedAltCells: ['A-01-01-09'] }), line(2)] });
    let state = scan(loaded(t), 'BC-1');
    state = scan(state, 'A-99-99-99', 2000);
    expect(state.error?.code).toBe(ERROR_CODES.E_SOURCE_CELL);
    expect(state.step).toBe('SCAN_SOURCE_CELL');
    state = scan(state, 'A-01-01-09', 3000);
    expect(state.step).toBe('ENTER_QTY');
  });

  it('количество: 0, больше плана и дробное блокируются; верное ведёт дальше', () => {
    const base = confirmQtyReady();
    for (const qty of [0, 6, 2.5]) {
      const state = confirmQty(base, qty);
      expect(state.error?.code).toBe(ERROR_CODES.E_QTY);
      expect(state.step).toBe('ENTER_QTY');
    }
    expect(confirmQty(base, 3).step).toBe('SCAN_DEST_CELL');
  });

  it('per_task: после количества сразу COMMIT, конечная ячейка сохраняется между строками', () => {
    let state = loaded(task({ destCellMode: 'per_task', destCell: 'T-01' }));
    state = scan(state, 'T-01');
    state = scan(state, 'BC-1', 2000);
    state = scan(state, 'A-01-01-01', 3000);
    state = confirmQty(state, 5);
    expect(state.step).toBe('COMMIT');
    state = commitOk(state, 'line-2');
    expect(state.lineId).toBe('line-2');
    expect(state.scannedDestCell).toBe('T-01');
    expect(state.step).toBe('SCAN_PRODUCT');
  });

  it('cell_first: сначала ячейка, потом товар', () => {
    let state = loaded(task(), 'cell_first');
    expect(state.step).toBe('SCAN_SOURCE_CELL');
    state = scan(state, 'A-01-01-01');
    expect(state.step).toBe('SCAN_PRODUCT');
    state = scan(state, 'BC-1', 2000);
    expect(state.step).toBe('ENTER_QTY');
  });

  it('двойной скан того же кода на том же шаге < 800 мс игнорируется без ошибки', () => {
    let state = loaded();
    state = scan(state, 'BC-9', 1000);
    expect(state.error?.code).toBe(ERROR_CODES.E_PRODUCT);
    const ignored = scan(state, 'BC-9', 1500);
    expect(ignored.step).toBe('SCAN_PRODUCT');
    expect(ignored.error?.code).toBe(ERROR_CODES.E_PRODUCT);
    expect(ignored.lastScan?.at).toBe(1500);
    const processed = scan(ignored, 'BC-9', 2400);
    expect(processed.lastScan?.at).toBe(2400);
  });

  it('BACK: возврат по шагам до COMMIT, значения очищаются; на COMMIT назад нельзя', () => {
    let state = loaded();
    state = scan(state, 'BC-1');
    state = scan(state, 'A-01-01-01', 2000);
    state = confirmQty(state, 5);
    state = scan(state, 'T-02', 3000);
    expect(state.step).toBe('COMMIT');
    const afterBack = pickReducer(state, { type: 'BACK' });
    expect(afterBack.step).toBe('COMMIT');

    let s2 = loaded();
    s2 = scan(s2, 'BC-1');
    s2 = scan(s2, 'A-01-01-01', 2000);
    s2 = confirmQty(s2, 5);
    s2 = pickReducer(s2, { type: 'BACK' });
    expect(s2.step).toBe('ENTER_QTY');
    expect(s2.scannedBarcode).toBe('BC-1');
    s2 = pickReducer(s2, { type: 'BACK' });
    expect(s2.step).toBe('SCAN_SOURCE_CELL');
    expect(s2.scannedSourceCell).toBeNull();
    s2 = pickReducer(s2, { type: 'BACK' });
    expect(s2.step).toBe('SCAN_PRODUCT');
    expect(s2.scannedBarcode).toBeNull();
    s2 = pickReducer(s2, { type: 'BACK' });
    expect(s2.step).toBe('SCAN_PRODUCT');
  });

  it('COMMIT_FAIL: ошибка остаётся на шаге COMMIT; retry с тем же ключом идемпотентности', () => {
    let state = loaded();
    state = scan(state, 'BC-1');
    state = scan(state, 'A-01-01-01', 2000);
    state = confirmQty(state, 5);
    state = scan(state, 'T-02', 3000);
    state = pickReducer(state, {
      type: 'COMMIT_FAIL',
      error: { code: ERROR_CODES.E_NETWORK, message: 'Сервер недоступен', details: {} },
    });
    expect(state.step).toBe('COMMIT');
    expect(state.error?.code).toBe(ERROR_CODES.E_NETWORK);
    const retried = pickReducer(state, { type: 'RETRY_COMMIT' });
    expect(retried.commitAttempt).toBe(2);
    expect(retried.idempotencyKey).toBe('key-1');
    expect(retried.error).toBeNull();
  });

  it('COMMIT_OK: следующая строка сбрасывает сканы; последняя → TASK_DONE', () => {
    let state = loaded();
    state = scan(state, 'BC-1');
    state = scan(state, 'A-01-01-01', 2000);
    state = confirmQty(state, 5);
    state = scan(state, 'T-02', 3000);
    state = commitOk(state, 'line-2');
    expect(state.lineId).toBe('line-2');
    expect(state.scannedBarcode).toBeNull();
    expect(state.scannedDestCell).toBeNull();
    expect(state.qty).toBeNull();
    expect(state.idempotencyKey).toBeNull();
    expect(currentLine(state)?.seq).toBe(2);

    state = scan(state, 'BC-2', 4000);
    state = scan(state, 'A-01-01-02', 5000);
    state = confirmQty(state, 5);
    state = scan(state, 'T-02', 6000);
    state = commitOk(state, null);
    expect(state.step).toBe('TASK_DONE');
  });

  it('скан на COMMIT и TASK_DONE игнорируется', () => {
    let state = loaded();
    state = scan(state, 'BC-1');
    state = scan(state, 'A-01-01-01', 2000);
    state = confirmQty(state, 5);
    state = scan(state, 'T-02', 3000);
    expect(scan(state, 'BC-1', 4000)).toEqual(state);
    const done = commitOk(state, null);
    expect(scan(done, 'BC-2', 5000)).toEqual(done);
  });
});

function confirmQtyReady(): PickState {
  let state = loaded();
  state = scan(state, 'BC-1');
  return scan(state, 'A-01-01-01', 2000);
}

describe('pickMachine: недостача и пропуск', () => {
  it('SHORTAGE на шаге товара: qty 2 + причина → COMMIT без сканов', () => {
    const state = loaded();
    const next = pickReducer(state, {
      type: 'SHORTAGE',
      qty: 2,
      reason: 'less_than_planned',
      commitKey: 'key-s',
    });
    expect(next.step).toBe('COMMIT');
    expect(next.qty).toBe(2);
    expect(next.shortageReason).toBe('less_than_planned');
    expect(next.idempotencyKey).toBe('key-s');
    expect(next.scannedBarcode).toBeNull();
  });

  it('SHORTAGE: qty = остатку, отрицательное и дробное блокируются E_QTY', () => {
    const state = loaded();
    for (const qty of [5, -1, 2.5]) {
      const next = pickReducer(state, {
        type: 'SHORTAGE',
        qty,
        reason: 'not_found',
        commitKey: 'key-s',
      });
      expect(next.error?.code).toBe(ERROR_CODES.E_QTY);
      expect(next.step).toBe('SCAN_PRODUCT');
    }
  });

  it('SKIP на любом шаге строки → COMMIT с qty 0 и причиной', () => {
    const fromScan = pickReducer(loaded(), {
      type: 'SKIP',
      reason: 'not_found',
      commitKey: 'key-k',
    });
    expect(fromScan.step).toBe('COMMIT');
    expect(fromScan.qty).toBe(0);
    expect(fromScan.shortageReason).toBe('not_found');

    const fromQty = pickReducer(confirmQtyReady(), {
      type: 'SKIP',
      reason: 'damaged',
      commitKey: 'key-k2',
    });
    expect(fromQty.step).toBe('COMMIT');
    expect(fromQty.qty).toBe(0);
  });

  it('SHORTAGE/SKIP на COMMIT, TASK_DONE и до первой строки игнорируются', () => {
    let state = loaded();
    state = scan(state, 'BC-1');
    state = scan(state, 'A-01-01-01', 2000);
    state = confirmQty(state, 5);
    state = scan(state, 'T-02', 3000);
    const shortage = pickReducer(state, { type: 'SHORTAGE', qty: 1, reason: 'other', commitKey: 'x' });
    expect(shortage).toEqual(state);
    const skip = pickReducer(state, { type: 'SKIP', reason: 'other', commitKey: 'x' });
    expect(skip).toEqual(state);

    const taskDest = loaded(task({ destCellMode: 'per_task', destCell: 'T-01' }));
    expect(
      pickReducer(taskDest, { type: 'SKIP', reason: 'other', commitKey: 'x' }),
    ).toEqual(taskDest);
  });

  it('CONFIRM_QTY на SCAN_DEST_CELL меняет количество и сохраняет шаг', () => {
    let state = confirmQtyReady();
    state = confirmQty(state, 5);
    expect(state.step).toBe('SCAN_DEST_CELL');
    const adjusted = confirmQty(state, 3);
    expect(adjusted.step).toBe('SCAN_DEST_CELL');
    expect(adjusted.qty).toBe(3);
    expect(adjusted.error).toBeNull();
  });

  it('COMMIT_OK после недостачи сбрасывает причину на новой строке', () => {
    let state = pickReducer(loaded(), {
      type: 'SHORTAGE',
      qty: 2,
      reason: 'less_than_planned',
      commitKey: 'key-s',
    });
    state = commitOk(state, 'line-2');
    expect(state.shortageReason).toBeNull();
    expect(state.qty).toBeNull();
    expect(state.lineId).toBe('line-2');
  });
});