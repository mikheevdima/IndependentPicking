import type { PickTask } from '../../../../shared/types';

export interface SummaryCounts {
  totalLines: number;
  pickedLines: number;
  shortLines: number;
  skippedLines: number;
  qtyPlanned: number;
  qtyPicked: number;
}

export function summaryCounts(task: PickTask): SummaryCounts {
  const count = (status: string) => task.lines.filter((l) => l.status === status).length;
  return {
    totalLines: task.lines.length,
    pickedLines: count('picked'),
    shortLines: count('short'),
    skippedLines: count('skipped'),
    qtyPlanned: task.lines.reduce((acc, l) => acc + l.qtyPlanned, 0),
    qtyPicked: task.lines.reduce((acc, l) => acc + l.qtyPicked, 0),
  };
}