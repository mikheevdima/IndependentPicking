import { useEffect, useRef, type Dispatch } from 'react';
import { useNavigate } from 'react-router-dom';
import { ERROR_CODES } from '../../../shared/errorCodes';
import type { PickConfirmation } from '../../../shared/types';
import { DataSourceError, type DataSource } from '../data/DataSource';
import { logEvent } from '../data/log';
import { currentLine, type PickAction, type PickState } from '../domain/pickMachine';

interface CommitFeedback {
  success: () => void;
  error: () => void;
}

export function useCommit(
  state: PickState,
  ds: DataSource,
  dispatch: Dispatch<PickAction>,
  feedback: CommitFeedback,
): void {
  const navigate = useNavigate();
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
    ds.confirm(state.task.id, confirmation)
      .then((result) => {
        logEvent('action', 'commit ok', { lineId: line.id, qty: confirmation.qty });
        feedback.success();
        dispatch({ type: 'COMMIT_OK', result });
      })
      .catch((e: unknown) => {
        feedback.error();
        const code = e instanceof DataSourceError ? e.code : ERROR_CODES.E_NETWORK;
        const message = e instanceof Error ? e.message : String(e);
        logEvent('error', 'commit failed', { lineId: line.id, code });
        if (e instanceof DataSourceError && e.code === ERROR_CODES.E_TASK_LOCKED) {
          navigate('/', { replace: true });
          return;
        }
        dispatch({ type: 'COMMIT_FAIL', error: { code, message, details: {} } });
      });
  }, [state, ds, dispatch, navigate, feedback]);
}