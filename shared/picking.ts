import type { PickConfirmation, PickLine, PickLineStatus, PickTask } from './types';
import { ERROR_CODES, type ErrorCode } from './errorCodes';

export const DEFAULT_OPERATOR_ID = 'operator-1';

export interface OpError {
  code: ErrorCode;
  status: number;
  message: string;
  details: Record<string, unknown>;
}

export type OpResult<T> = { ok: true; value: T } | { ok: false; error: OpError };

export interface ConfirmResult {
  line: PickLine;
  task: PickTask;
  nextLineId: string | null;
}

export interface TaskSummary {
  task: PickTask;
  totalLines: number;
  pickedLines: number;
  shortLines: number;
  skippedLines: number;
  qtyPlanned: number;
  qtyPicked: number;
  startedAt: string | null;
  finishedAt: string;
}

export interface TaskTiming {
  startedAt: string | null;
  finishedAt: string;
}

function fail(
  code: ErrorCode,
  status: number,
  message: string,
  details: Record<string, unknown> = {},
): OpResult<never> {
  return { ok: false, error: { code, status, message, details } };
}

export function startTask(
  task: PickTask,
  operatorId: string,
  currentLock: string | null,
): OpResult<PickTask> {
  if (task.status === 'done' || task.status === 'cancelled') {
    return fail(ERROR_CODES.E_TASK_LOCKED, 409, 'Задание уже завершено или отменено');
  }
  if (currentLock && currentLock !== operatorId) {
    return fail(ERROR_CODES.E_TASK_LOCKED, 409, 'Задание занято другим оператором', {
      lockedBy: currentLock,
    });
  }
  return { ok: true, value: { ...structuredClone(task), status: 'in_progress' } };
}

export function releaseTask(task: PickTask): OpResult<PickTask> {
  return { ok: true, value: structuredClone(task) };
}

export function applyConfirmation(
  task: PickTask,
  c: PickConfirmation,
  currentLock: string | null,
): OpResult<ConfirmResult> {
  if (task.status !== 'in_progress') {
    return fail(ERROR_CODES.E_TASK_LOCKED, 409, 'Задание не в работе — сначала «Начать отбор»');
  }
  if (currentLock && c.operatorId && c.operatorId !== currentLock) {
    return fail(ERROR_CODES.E_TASK_LOCKED, 409, 'Задание занято другим оператором', {
      lockedBy: currentLock,
    });
  }
  const next = structuredClone(task);
  const line = next.lines.find((l) => l.id === c.lineId);
  if (!line) {
    return fail(ERROR_CODES.E_NOT_FOUND, 404, `Строка ${c.lineId} не найдена в задании ${task.id}`);
  }
  if (line.status !== 'pending') {
    return fail(ERROR_CODES.E_LINE_CLOSED, 409, 'Строка уже закрыта', { status: line.status });
  }
  const remaining = line.qtyPlanned - line.qtyPicked;
  if (!Number.isInteger(c.qty) || c.qty < 0 || c.qty > remaining) {
    return fail(ERROR_CODES.E_QTY, 400, 'Количество должно быть целым и не больше остатка плана', {
      qtyPlanned: line.qtyPlanned,
      qtyPicked: line.qtyPicked,
    });
  }
  if (c.qty === 0) {
    if (!c.shortageReason) {
      return fail(ERROR_CODES.E_QTY, 400, 'Пропуск строки требует причину');
    }
    line.status = 'skipped';
  } else {
    // Недостача/пропуск доступны на любом шаге (SPEC §5), сканы могут быть неполными:
    // при наличии причины сканы не проверяются.
    if (!c.shortageReason) {
      if (c.scannedBarcode !== line.barcode) {
        return fail(ERROR_CODES.E_PRODUCT, 400, `Отсканирован другой товар: ${c.scannedBarcode}`, {
          expected: line.barcode,
        });
      }
      const allowedCells = [line.sourceCell, ...line.allowedAltCells];
      if (!allowedCells.includes(c.scannedSourceCell)) {
        return fail(ERROR_CODES.E_SOURCE_CELL, 400, 'Неверная ячейка-источник', {
          expected: line.sourceCell,
          allowedAltCells: line.allowedAltCells,
        });
      }
      if (next.destCellMode === 'per_task') {
        if (c.scannedDestCell !== next.destCell) {
          return fail(ERROR_CODES.E_DEST_CELL, 400, 'Неверная конечная ячейка', {
            expected: next.destCell,
          });
        }
      } else if (!c.scannedDestCell) {
        return fail(ERROR_CODES.E_DEST_CELL, 400, 'Конечная ячейка не отсканирована');
      }
      if (c.qty < remaining) {
        return fail(ERROR_CODES.E_QTY, 400, 'Недостача требует причину');
      }
    }
    line.status = c.qty === remaining ? 'picked' : 'short';
  }
  line.qtyPicked = c.qty;
  const nextLine = next.lines
    .filter((l) => l.status === 'pending' && l.seq > line.seq)
    .sort((a, b) => a.seq - b.seq)[0];
  return { ok: true, value: { line, task: next, nextLineId: nextLine ? nextLine.id : null } };
}

export function finishTask(task: PickTask, timing: TaskTiming): OpResult<TaskSummary> {
  if (task.status === 'cancelled') {
    return fail(ERROR_CODES.E_TASK_LOCKED, 409, 'Задание отменено');
  }
  const pending = task.lines.filter((l) => l.status === 'pending');
  if (pending.length > 0) {
    return fail(ERROR_CODES.E_LINE_CLOSED, 409, 'Есть незакрытые строки', {
      pendingLineIds: pending.map((l) => l.id),
    });
  }
  const next = structuredClone(task);
  next.status = 'done';
  const count = (status: PickLineStatus) => next.lines.filter((l) => l.status === status).length;
  const sum = (pick: (l: PickLine) => number) => next.lines.reduce((acc, l) => acc + pick(l), 0);
  return {
    ok: true,
    value: {
      task: next,
      totalLines: next.lines.length,
      pickedLines: count('picked'),
      shortLines: count('short'),
      skippedLines: count('skipped'),
      qtyPlanned: sum((l) => l.qtyPlanned),
      qtyPicked: sum((l) => l.qtyPicked),
      startedAt: timing.startedAt,
      finishedAt: timing.finishedAt,
    },
  };
}