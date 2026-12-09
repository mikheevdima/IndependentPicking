import { ERROR_CODES } from '../../../shared/errorCodes';
import type { PickLine, PickTask } from '../../../shared/types';
import { ru } from '../i18n/ru';

export const DUPLICATE_SCAN_WINDOW_MS = 800;

export interface ValidationError {
  code: string;
  message: string;
  details: Record<string, unknown>;
}

export interface LastScan {
  code: string;
  step: string;
  at: number;
}

function err(
  code: string,
  message: string,
  details: Record<string, unknown> = {},
): ValidationError {
  return { code, message, details };
}

export function validateBarcode(line: PickLine, code: string): ValidationError | null {
  if (code === line.barcode) return null;
  return err(ERROR_CODES.E_PRODUCT, ru.errors.product(code), { expected: line.barcode });
}

export function validateSourceCell(line: PickLine, code: string): ValidationError | null {
  if ([line.sourceCell, ...line.allowedAltCells].includes(code)) return null;
  return err(ERROR_CODES.E_SOURCE_CELL, ru.errors.sourceCell, {
    expected: line.sourceCell,
    allowedAltCells: line.allowedAltCells,
  });
}

export function validateDestCell(task: PickTask, code: string): ValidationError | null {
  if (task.destCellMode === 'per_task') {
    if (code === task.destCell) return null;
    return err(ERROR_CODES.E_DEST_CELL, ru.errors.destCell, { expected: task.destCell });
  }
  if (code.length > 0) return null;
  return err(ERROR_CODES.E_DEST_CELL, ru.errors.destCell, {});
}

export function validateQty(line: PickLine, qty: number): ValidationError | null {
  const remaining = line.qtyPlanned - line.qtyPicked;
  if (Number.isInteger(qty) && qty > 0 && qty <= remaining) return null;
  return err(ERROR_CODES.E_QTY, ru.errors.qty, {
    qtyPlanned: line.qtyPlanned,
    qtyPicked: line.qtyPicked,
  });
}

export function isDuplicateScan(
  last: LastScan | null,
  code: string,
  step: string,
  now: number,
): boolean {
  return (
    last !== null &&
    last.code === code &&
    last.step === step &&
    now - last.at < DUPLICATE_SCAN_WINDOW_MS
  );
}