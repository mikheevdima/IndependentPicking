import { useEffect, useRef, type Dispatch } from 'react';
import { applyConfirmation } from '../../../shared/picking';
import type { PickConfirmation } from '../../../shared/types';
import { logEvent } from '../data/log';
import { currentLine, type PickAction, type PickState } from '../domain/pickMachine';

interface CommitFeedback {
  success: () => void;
  error: () => void;
}

type Enqueue = (taskId: string, confirmation: PickConfirmation) => void;

// Оптимистичный COMMIT (SPEC §9): строка закрывается локально, UI идёт дальше,
// подтверждение уходит в офлайн-очередь и отправляется в фоне.
export function useCommit(
  state: PickState,
  dispatch: Dispatch<PickAction>,
  feedback: CommitFeedback,
  enqueue: Enqueue,
): void {
  const handledAttempt = useRef(0);

  useEffect(() => {
    if (state.step !== 'COMMIT' || !state.task || !state.lineId || !state.idempotencyKey) return;
    if (handledAttempt.current === state.commitAttempt) return;
    handledAttempt.current = state.commitAttempt;
    const line = currentLine(state);
    if (!line) return;
    const confirmation: PickConfirmation = {
      idempotencyKey: state.idempotencyKey,
      taskId: state.task.id,
      lineId: line.id,
      scannedBarcode: state.scannedBarcode ?? '',
      scannedSourceCell: state.scannedSourceCell ?? '',
      scannedDestCell: state.scannedDestCell ?? '',
      qty: state.qty ?? 0,
      shortageReason: state.shortageReason ?? undefined,
      ts: new Date().toISOString(),
    };
    const local = applyConfirmation(state.task, confirmation, null);
    if (!local.ok) {
      feedback.error();
      logEvent('error', 'local commit failed', { lineId: line.id, code: local.error.code });
      dispatch({ type: 'COMMIT_FAIL', error: local.error });
      return;
    }
    logEvent('action', 'commit optimistic', { lineId: line.id, qty: confirmation.qty });
    enqueue(state.task.id, confirmation);
    feedback.success();
    dispatch({ type: 'COMMIT_OK', result: local.value });
  }, [state, dispatch, feedback, enqueue]);
}