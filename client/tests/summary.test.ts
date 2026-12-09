import { describe, expect, it } from 'vitest';
import type { PickLine, PickTask } from '../../shared/types';
import { summaryCounts } from '../src/screens/Summary/counts';
import { durationMs, formatDuration } from '../src/screens/Summary/duration';

function line(seq: number, overrides: Partial<PickLine> = {}): PickLine {
  return {
    id: `line-${seq}`,
    taskId: 'task-1',
    seq,
    sku: `SKU-${seq}`,
    barcode: `BC-${seq}`,
    name: `Товар ${seq}`,
    unit: 'шт',
    sourceCell: 'A-01-01-01',
    allowedAltCells: [],
    qtyPlanned: 5,
    qtyPicked: 0,
    status: 'pending',
    ...overrides,
  };
}

function task(lines: PickLine[]): PickTask {
  return {
    id: 'task-1',
    number: 'PICK-0001',
    status: 'in_progress',
    priority: 1,
    createdAt: '2026-12-08T08:00:00.000Z',
    destCellMode: 'per_line',
    lines,
  };
}

describe('summaryCounts', () => {
  it('считает строки по статусам и количества план/факт', () => {
    const counts = summaryCounts(
      task([
        line(1, { status: 'picked', qtyPicked: 5 }),
        line(2, { status: 'short', qtyPicked: 2, qtyPlanned: 4 }),
        line(3, { status: 'skipped' }),
        line(4, { status: 'picked', qtyPicked: 3, qtyPlanned: 3 }),
      ]),
    );
    expect(counts).toEqual({
      totalLines: 4,
      pickedLines: 2,
      shortLines: 1,
      skippedLines: 1,
      qtyPlanned: 17,
      qtyPicked: 10,
    });
  });

  it('пустое задание — нули', () => {
    expect(summaryCounts(task([]))).toEqual({
      totalLines: 0,
      pickedLines: 0,
      shortLines: 0,
      skippedLines: 0,
      qtyPlanned: 0,
      qtyPicked: 0,
    });
  });
});

describe('время задания', () => {
  it('formatDuration: мм:сс и ч:мм:сс, отрицательное → 0:00', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65_000)).toBe('1:05');
    expect(formatDuration(3_725_000)).toBe('1:02:05');
    expect(formatDuration(-5000)).toBe('0:00');
  });

  it('durationMs: разница ISO-времени; null без startedAt или при мусоре', () => {
    expect(
      durationMs('2026-12-09T08:00:00.000Z', '2026-12-09T08:01:05.000Z'),
    ).toBe(65_000);
    expect(durationMs(null, '2026-12-09T08:01:05.000Z')).toBeNull();
    expect(durationMs('мусор', '2026-12-09T08:01:05.000Z')).toBeNull();
    expect(
      durationMs('2026-12-09T08:01:05.000Z', '2026-12-09T08:00:00.000Z'),
    ).toBe(0);
  });
});