import type { PickState, PickStep } from '../../domain/pickMachine';
import { ru } from '../../i18n/ru';
import type { StepperItem } from './Stepper';

const STEP_LABELS: Record<string, string> = {
  SCAN_PRODUCT: ru.stepProduct,
  SCAN_SOURCE_CELL: ru.stepSourceCell,
  ENTER_QTY: ru.stepQty,
  SCAN_DEST_CELL: ru.stepDestCell,
};

export function buildStepperItems(state: PickState): StepperItem[] {
  const task = state.task;
  if (!task) return [];
  const first: PickStep = state.scanOrder === 'cell_first' ? 'SCAN_SOURCE_CELL' : 'SCAN_PRODUCT';
  const second: PickStep = first === 'SCAN_PRODUCT' ? 'SCAN_SOURCE_CELL' : 'SCAN_PRODUCT';
  const seq: PickStep[] = [first, second, 'ENTER_QTY'];
  if (task.destCellMode !== 'per_task') seq.push('SCAN_DEST_CELL');
  const idx =
    state.step === 'COMMIT' || state.step === 'TASK_DONE' ? seq.length : seq.indexOf(state.step);
  const items = seq.map(
    (s, i): StepperItem => ({
      key: s,
      label: STEP_LABELS[s],
      state: i < idx ? 'done' : i === idx ? 'current' : 'pending',
    }),
  );
  if (task.destCellMode === 'per_task') {
    items.push({
      key: 'SCAN_DEST_CELL',
      label: STEP_LABELS.SCAN_DEST_CELL,
      state: state.scannedDestCell
        ? 'done'
        : state.lineId === null && state.step === 'SCAN_DEST_CELL'
          ? 'current'
          : 'pending',
    });
  }
  return items;
}