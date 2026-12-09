import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DataSourceError, type DataSource } from '../client/src/data/DataSource';
import { ERROR_CODES } from '../shared/errorCodes';
import type { PickConfirmation, PickLine, PickTask } from '../shared/types';

export interface DsFixture {
  ds: DataSource;
  dispose?: () => Promise<void>;
}

function confirmation(
  task: PickTask,
  line: PickLine,
  overrides: Partial<PickConfirmation> = {},
): PickConfirmation {
  return {
    idempotencyKey: crypto.randomUUID(),
    taskId: task.id,
    lineId: line.id,
    scannedBarcode: line.barcode,
    scannedSourceCell: line.sourceCell,
    scannedDestCell: task.destCell ?? 'T-02',
    qty: line.qtyPlanned,
    ts: new Date().toISOString(),
    ...overrides,
  };
}

async function expectError(
  promise: Promise<unknown>,
  code: string,
  status: number,
): Promise<DataSourceError> {
  try {
    await promise;
  } catch (e) {
    expect(e).toBeInstanceOf(DataSourceError);
    const error = e as DataSourceError;
    expect(error.code).toBe(code);
    expect(error.status).toBe(status);
    return error;
  }
  throw new Error(`Ожидалась ошибка ${code}, но запрос завершился успешно`);
}

export function runContractSuite(label: string, create: () => Promise<DsFixture>): void {
  describe(`контракт DataSource: ${label}`, () => {
    let ds: DataSource;
    let dispose: (() => Promise<void>) | undefined;

    beforeEach(async () => {
      const fixture = await create();
      ds = fixture.ds;
      dispose = fixture.dispose;
    });

    afterEach(async () => {
      await dispose?.();
    });

    it('список заданий: 3 новых, фильтр по статусу', async () => {
      const tasks = await ds.listTasks();
      expect(tasks).toHaveLength(3);
      expect(tasks.every((t) => t.status === 'new')).toBe(true);
      await ds.startTask('task-1');
      expect(await ds.listTasks(['new'])).toHaveLength(2);
      expect(await ds.listTasks(['in_progress'])).toHaveLength(1);
      expect(await ds.listTasks(['new', 'in_progress'])).toHaveLength(3);
    });

    it('getTask возвращает строки по порядку; неизвестное задание — 404', async () => {
      const task = await ds.getTask('task-1');
      expect(task.lines.map((l) => l.seq)).toEqual([1, 2, 3, 4]);
      await expectError(ds.getTask('no-such-task'), ERROR_CODES.E_NOT_FOUND, 404);
    });

    it('start берёт задание в работу; чужой оператор получает E_TASK_LOCKED', async () => {
      const task = await ds.startTask('task-1', 'op-1');
      expect(task.status).toBe('in_progress');
      await expectError(ds.startTask('task-1', 'op-2'), ERROR_CODES.E_TASK_LOCKED, 409);
      const again = await ds.startTask('task-1', 'op-1');
      expect(again.status).toBe('in_progress');
    });

    it('release снимает блокировку — другой оператор может взять задание', async () => {
      await ds.startTask('task-1', 'op-1');
      await ds.releaseTask('task-1');
      const task = await ds.startTask('task-1', 'op-2');
      expect(task.status).toBe('in_progress');
    });

    it('верное подтверждение закрывает строку как picked и даёт nextLineId', async () => {
      await ds.startTask('task-1');
      const task = await ds.getTask('task-1');
      const result = await ds.confirm('task-1', confirmation(task, task.lines[0]));
      expect(result.line.status).toBe('picked');
      expect(result.line.qtyPicked).toBe(6);
      expect(result.nextLineId).toBe(task.lines[1].id);
      expect(result.task.lines[0].status).toBe('picked');
    });

    it('повтор с тем же idempotencyKey не удваивает отбор', async () => {
      await ds.startTask('task-1');
      const task = await ds.getTask('task-1');
      const c = confirmation(task, task.lines[0]);
      const first = await ds.confirm('task-1', c);
      const second = await ds.confirm('task-1', c);
      expect(second).toEqual(first);
      expect((await ds.getTask('task-1')).lines[0].qtyPicked).toBe(6);
    });

    it('неверный товар и неверная ячейка блокируют; альтернативная ячейка проходит', async () => {
      await ds.startTask('task-1');
      const task = await ds.getTask('task-1');
      const line = task.lines[0];
      await expectError(
        ds.confirm('task-1', confirmation(task, line, { scannedBarcode: '4600000000022' })),
        ERROR_CODES.E_PRODUCT,
        400,
      );
      await expectError(
        ds.confirm('task-1', confirmation(task, line, { scannedSourceCell: 'A-99-99-99' })),
        ERROR_CODES.E_SOURCE_CELL,
        400,
      );
      const alt = await ds.confirm(
        'task-1',
        confirmation(task, line, { scannedSourceCell: 'A-01-01-02' }),
      );
      expect(alt.line.status).toBe('picked');
    });

    it('per_task: неверная конечная ячейка блокирует, верная проходит', async () => {
      await ds.startTask('task-2');
      const task = await ds.getTask('task-2');
      await expectError(
        ds.confirm('task-2', confirmation(task, task.lines[0], { scannedDestCell: 'T-99' })),
        ERROR_CODES.E_DEST_CELL,
        400,
      );
      const ok = await ds.confirm('task-2', confirmation(task, task.lines[0]));
      expect(ok.line.status).toBe('picked');
    });

    it('количество: 0 без причины, больше плана и дробное блокируются', async () => {
      await ds.startTask('task-1');
      const task = await ds.getTask('task-1');
      const line = task.lines[0];
      await expectError(ds.confirm('task-1', confirmation(task, line, { qty: 0 })), ERROR_CODES.E_QTY, 400);
      await expectError(ds.confirm('task-1', confirmation(task, line, { qty: 7 })), ERROR_CODES.E_QTY, 400);
      await expectError(ds.confirm('task-1', confirmation(task, line, { qty: 1.5 })), ERROR_CODES.E_QTY, 400);
    });

    it('недостача с причиной закрывает как short, пропуск — как skipped', async () => {
      await ds.startTask('task-1');
      const task = await ds.getTask('task-1');
      const short = await ds.confirm(
        'task-1',
        confirmation(task, task.lines[0], { qty: 2, shortageReason: 'less_than_planned' }),
      );
      expect(short.line.status).toBe('short');
      expect(short.line.qtyPicked).toBe(2);
      const skipped = await ds.confirm(
        'task-1',
        confirmation(task, task.lines[1], {
          qty: 0,
          shortageReason: 'not_found',
          scannedBarcode: '',
          scannedSourceCell: '',
          scannedDestCell: '',
        }),
      );
      expect(skipped.line.status).toBe('skipped');
    });

    it('недостача на раннем шаге без сканов принимается (исключительный поток)', async () => {
      await ds.startTask('task-1');
      const task = await ds.getTask('task-1');
      const short = await ds.confirm(
        'task-1',
        confirmation(task, task.lines[0], {
          qty: 2,
          shortageReason: 'less_than_planned',
          scannedBarcode: '',
          scannedSourceCell: '',
          scannedDestCell: '',
        }),
      );
      expect(short.line.status).toBe('short');
      expect(short.line.qtyPicked).toBe(2);
    });

    it('повторное подтверждение закрытой строки с новым ключом — E_LINE_CLOSED', async () => {
      await ds.startTask('task-1');
      const task = await ds.getTask('task-1');
      await ds.confirm('task-1', confirmation(task, task.lines[0]));
      await expectError(
        ds.confirm('task-1', confirmation(task, task.lines[0])),
        ERROR_CODES.E_LINE_CLOSED,
        409,
      );
    });

    it('подтверждение без start — E_TASK_LOCKED', async () => {
      const task = await ds.getTask('task-1');
      await expectError(
        ds.confirm('task-1', confirmation(task, task.lines[0])),
        ERROR_CODES.E_TASK_LOCKED,
        409,
      );
    });

    it('finish: рано — ошибка; все строки закрыты — done и итог; повторный вход запрещён', async () => {
      await ds.startTask('task-2');
      const task = await ds.getTask('task-2');
      await expectError(ds.finishTask('task-2'), ERROR_CODES.E_LINE_CLOSED, 409);
      for (const line of task.lines) {
        await ds.confirm('task-2', confirmation(task, line));
      }
      const summary = await ds.finishTask('task-2');
      expect(summary.task.status).toBe('done');
      expect(summary.totalLines).toBe(3);
      expect(summary.pickedLines).toBe(3);
      expect(summary.qtyPicked).toBe(11);
      expect(summary.startedAt).not.toBeNull();
      expect(Number.isNaN(Date.parse(summary.finishedAt))).toBe(false);
      expect(Date.parse(summary.finishedAt)).toBeGreaterThanOrEqual(Date.parse(summary.startedAt!));
      const again = await ds.finishTask('task-2');
      expect(again.task.status).toBe('done');
      expect(again.pickedLines).toBe(3);
      await expectError(ds.startTask('task-2'), ERROR_CODES.E_TASK_LOCKED, 409);
    });

    it('последняя строка: nextLineId = null', async () => {
      await ds.startTask('task-2');
      const task = await ds.getTask('task-2');
      let result = await ds.confirm('task-2', confirmation(task, task.lines[0]));
      result = await ds.confirm('task-2', confirmation(task, task.lines[1]));
      result = await ds.confirm('task-2', confirmation(task, task.lines[2]));
      expect(result.nextLineId).toBeNull();
    });
  });
}