import type { ConfirmResult } from '../data/DataSource';
import { ERROR_CODES } from '../../../shared/errorCodes';
import type { PickLine, PickTask, ShortageReason } from '../../../shared/types';
import { ru } from '../i18n/ru';
import {
  isDuplicateScan,
  validateBarcode,
  validateDestCell,
  validateQty,
  validateSourceCell,
  type LastScan,
  type ValidationError,
} from './validators';

export type ScanOrder = 'product_first' | 'cell_first';

export type PickStep =
  | 'SCAN_PRODUCT'
  | 'SCAN_SOURCE_CELL'
  | 'ENTER_QTY'
  | 'SCAN_DEST_CELL'
  | 'COMMIT'
  | 'TASK_DONE';

export interface PickState {
  task: PickTask | null;
  lineId: string | null;
  step: PickStep;
  scanOrder: ScanOrder;
  scannedBarcode: string | null;
  scannedSourceCell: string | null;
  scannedDestCell: string | null;
  qty: number | null;
  shortageReason: ShortageReason | null;
  error: ValidationError | null;
  lastScan: LastScan | null;
  idempotencyKey: string | null;
  commitAttempt: number;
}

export type PickAction =
  | { type: 'TASK_LOADED'; task: PickTask }
  | { type: 'SCAN'; code: string; now: number; commitKey: string }
  | { type: 'CONFIRM_QTY'; qty: number; commitKey: string }
  | { type: 'SHORTAGE'; qty: number; reason: ShortageReason; commitKey: string }
  | { type: 'SKIP'; reason: ShortageReason; commitKey: string }
  | { type: 'BACK' }
  | { type: 'RETRY_COMMIT' }
  | { type: 'COMMIT_OK'; result: ConfirmResult }
  | { type: 'COMMIT_FAIL'; error: ValidationError };

export function initialPickState(scanOrder: ScanOrder = 'product_first'): PickState {
  return {
    task: null,
    lineId: null,
    step: 'SCAN_PRODUCT',
    scanOrder,
    scannedBarcode: null,
    scannedSourceCell: null,
    scannedDestCell: null,
    qty: null,
    shortageReason: null,
    error: null,
    lastScan: null,
    idempotencyKey: null,
    commitAttempt: 0,
  };
}

export function currentLine(state: PickState): PickLine | null {
  return state.task?.lines.find((l) => l.id === state.lineId) ?? null;
}

function firstPendingLine(task: PickTask): PickLine | null {
  return [...task.lines].sort((a, b) => a.seq - b.seq).find((l) => l.status === 'pending') ?? null;
}

function firstScanStep(scanOrder: ScanOrder): PickStep {
  return scanOrder === 'cell_first' ? 'SCAN_SOURCE_CELL' : 'SCAN_PRODUCT';
}

function nextAfterFirstScan(state: PickState, from: PickStep): PickStep {
  const first = firstScanStep(state.scanOrder);
  if (from === first) {
    return first === 'SCAN_PRODUCT' ? 'SCAN_SOURCE_CELL' : 'SCAN_PRODUCT';
  }
  return 'ENTER_QTY';
}

function lineStepSequence(state: PickState): PickStep[] {
  const first = firstScanStep(state.scanOrder);
  const second: PickStep = first === 'SCAN_PRODUCT' ? 'SCAN_SOURCE_CELL' : 'SCAN_PRODUCT';
  const steps: PickStep[] = [first, second, 'ENTER_QTY'];
  if (state.task?.destCellMode !== 'per_task') steps.push('SCAN_DEST_CELL');
  return steps;
}

function openLine(state: PickState, task: PickTask, line: PickLine): PickState {
  return {
    ...state,
    task,
    lineId: line.id,
    step: firstScanStep(state.scanOrder),
    scannedBarcode: null,
    scannedSourceCell: null,
    scannedDestCell: task.destCellMode === 'per_task' ? state.scannedDestCell : null,
    qty: null,
    shortageReason: null,
    error: null,
    idempotencyKey: null,
  };
}

function canActOnLine(state: PickState): boolean {
  return (
    Boolean(state.task && currentLine(state)) &&
    state.step !== 'COMMIT' &&
    state.step !== 'TASK_DONE'
  );
}

function enterCommit(state: PickState, commitKey: string): PickState {
  return {
    ...state,
    step: 'COMMIT',
    error: null,
    idempotencyKey: commitKey,
    commitAttempt: state.commitAttempt + 1,
  };
}

export function pickReducer(state: PickState, action: PickAction): PickState {
  switch (action.type) {
    case 'TASK_LOADED': {
      const task = action.task;
      const line = firstPendingLine(task);
      if (!line) {
        return { ...state, task, lineId: null, step: 'TASK_DONE', error: null };
      }
      if (task.destCellMode === 'per_task') {
        return { ...state, task, lineId: null, step: 'SCAN_DEST_CELL', error: null };
      }
      return openLine(state, task, line);
    }

    case 'SCAN': {
      const code = action.code.trim();
      if (
        !state.task ||
        !code ||
        state.step === 'COMMIT' ||
        state.step === 'TASK_DONE' ||
        state.step === 'ENTER_QTY'
      ) {
        return state;
      }
      if (isDuplicateScan(state.lastScan, code, state.step, action.now)) {
        return { ...state, lastScan: { code, step: state.step, at: action.now } };
      }
      const lastScan: LastScan = { code, step: state.step, at: action.now };
      const line = currentLine(state);

      if (state.step === 'SCAN_DEST_CELL' && !line) {
        const error = validateDestCell(state.task, code);
        if (error) return { ...state, lastScan, error };
        const first = firstPendingLine(state.task);
        const withDest = { ...state, lastScan, scannedDestCell: code };
        if (!first) return { ...withDest, step: 'TASK_DONE' };
        return openLine(withDest, state.task, first);
      }

      if (!line) return state;

      if (state.step === 'SCAN_PRODUCT') {
        const error = validateBarcode(line, code);
        if (error) return { ...state, lastScan, error };
        return {
          ...state,
          lastScan,
          scannedBarcode: code,
          step: nextAfterFirstScan(state, 'SCAN_PRODUCT'),
          error: null,
        };
      }

      if (state.step === 'SCAN_SOURCE_CELL') {
        const error = validateSourceCell(line, code);
        if (error) return { ...state, lastScan, error };
        return {
          ...state,
          lastScan,
          scannedSourceCell: code,
          step: nextAfterFirstScan(state, 'SCAN_SOURCE_CELL'),
          error: null,
        };
      }

      if (state.step === 'SCAN_DEST_CELL') {
        const error = validateDestCell(state.task, code);
        if (error) return { ...state, lastScan, error };
        return enterCommit({ ...state, lastScan, scannedDestCell: code }, action.commitKey);
      }

      return state;
    }

    case 'CONFIRM_QTY': {
      const line = currentLine(state);
      const editable =
        state.step === 'ENTER_QTY' || (state.step === 'SCAN_DEST_CELL' && Boolean(line));
      if (!state.task || !line || !editable) return state;
      const error = validateQty(line, action.qty);
      if (error) return { ...state, error };
      const withQty = { ...state, qty: action.qty, shortageReason: null, error: null };
      if (state.step === 'SCAN_DEST_CELL') return withQty;
      if (state.task.destCellMode === 'per_task') {
        return enterCommit(withQty, action.commitKey);
      }
      return { ...withQty, step: 'SCAN_DEST_CELL' };
    }

    case 'SHORTAGE': {
      const line = currentLine(state);
      if (!canActOnLine(state) || !line) return state;
      const remaining = line.qtyPlanned - line.qtyPicked;
      if (!Number.isInteger(action.qty) || action.qty < 0 || action.qty >= remaining) {
        return {
          ...state,
          error: {
            code: ERROR_CODES.E_QTY,
            message: ru.errors.qty,
            details: { qtyPlanned: line.qtyPlanned, qtyPicked: line.qtyPicked },
          },
        };
      }
      return enterCommit(
        { ...state, qty: action.qty, shortageReason: action.reason, error: null },
        action.commitKey,
      );
    }

    case 'SKIP': {
      if (!canActOnLine(state)) return state;
      return enterCommit(
        { ...state, qty: 0, shortageReason: action.reason, error: null },
        action.commitKey,
      );
    }

    case 'BACK': {
      if (!state.task) return state;
      const sequence = lineStepSequence(state);
      const idx = sequence.indexOf(state.step);
      if (idx <= 0) return { ...state, error: null };
      const previous = sequence[idx - 1];
      const keep = new Set(sequence.slice(0, idx - 1));
      return {
        ...state,
        step: previous,
        error: null,
        scannedBarcode: keep.has('SCAN_PRODUCT') ? state.scannedBarcode : null,
        scannedSourceCell: keep.has('SCAN_SOURCE_CELL') ? state.scannedSourceCell : null,
        qty: keep.has('ENTER_QTY') ? state.qty : null,
        scannedDestCell: state.task.destCellMode === 'per_task' ? state.scannedDestCell : null,
      };
    }

    case 'RETRY_COMMIT': {
      if (state.step !== 'COMMIT') return state;
      return { ...state, error: null, commitAttempt: state.commitAttempt + 1 };
    }

    case 'COMMIT_OK': {
      const { task, nextLineId } = action.result;
      const next = nextLineId ? task.lines.find((l) => l.id === nextLineId) : null;
      if (!next) {
        return { ...state, task, lineId: null, step: 'TASK_DONE', error: null, idempotencyKey: null };
      }
      return openLine(state, task, next);
    }

    case 'COMMIT_FAIL': {
      return { ...state, error: action.error };
    }

    default:
      return state;
  }
}