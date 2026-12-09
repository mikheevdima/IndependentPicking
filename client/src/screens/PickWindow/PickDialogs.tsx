import type { ShortageReason } from '../../../../shared/types';
import { ru } from '../../i18n/ru';
import { QtyDialog } from '../QtyDialog';
import { ReasonDialog } from '../ReasonDialog';

export type DialogState =
  | { kind: 'none' }
  | { kind: 'qty' }
  | { kind: 'shortageQty' }
  | { kind: 'reason'; purpose: 'shortage' | 'skip'; qty?: number };

interface PickDialogsProps {
  dialog: DialogState;
  hasLine: boolean;
  qtyInitial: number;
  remaining: number;
  onConfirmQty: (qty: number) => void;
  onShortageQty: (qty: number) => void;
  onConfirmReason: (reason: ShortageReason) => void;
  onClose: () => void;
}

export function PickDialogs({
  dialog,
  hasLine,
  qtyInitial,
  remaining,
  onConfirmQty,
  onShortageQty,
  onConfirmReason,
  onClose,
}: PickDialogsProps) {
  return (
    <>
      {dialog.kind === 'qty' && hasLine && (
        <QtyDialog
          title={ru.qtyDialogTitle}
          initial={qtyInitial}
          max={remaining}
          allowZero={false}
          showAllByPlan
          onConfirm={onConfirmQty}
          onClose={onClose}
        />
      )}
      {dialog.kind === 'shortageQty' && hasLine && (
        <QtyDialog
          title={ru.shortageQtyTitle}
          initial={0}
          max={Math.max(0, remaining - 1)}
          allowZero
          showAllByPlan={false}
          onConfirm={onShortageQty}
          onClose={onClose}
        />
      )}
      {dialog.kind === 'reason' && (
        <ReasonDialog
          title={dialog.purpose === 'skip' ? ru.skipTitle : ru.reasonTitle}
          onConfirm={onConfirmReason}
          onClose={onClose}
        />
      )}
    </>
  );
}