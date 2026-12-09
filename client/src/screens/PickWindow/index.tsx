import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { ShortageReason } from '../../../../shared/types';
import type { DataSource } from '../../data/DataSource';
import { logEvent } from '../../data/log';
import { useQueue } from '../../data/QueueContext';
import { currentLine, initialPickState, pickReducer } from '../../domain/pickMachine';
import { useCommit } from '../../hooks/useCommit';
import { useFeedback } from '../../hooks/useFeedback';
import { useScanner } from '../../hooks/useScanner';
import { useTaskLoad } from '../../hooks/useTaskLoad';
import { ru } from '../../i18n/ru';
import { Summary } from '../Summary';
import { Footer } from './Footer';
import { Header } from './Header';
import { PickDialogs, type DialogState } from './PickDialogs';
import { ProductCard } from './ProductCard';
import { ScanField } from './ScanField';
import { Stepper } from './Stepper';
import { buildStepperItems } from './stepperItems';
import styles from './PickWindow.module.css';

const ALLOW_MANUAL_BARCODE =
  import.meta.env.DEV || import.meta.env.VITE_ALLOW_MANUAL_BARCODE === 'true';

export function PickWindow({ ds }: { ds: DataSource }) {
  const { taskId } = useParams<{ taskId: string }>();
  const navigate = useNavigate();
  const [state, dispatch] = useReducer(pickReducer, undefined, () => initialPickState());
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' });
  const feedback = useFeedback();
  const inputRef = useRef<HTMLInputElement>(null);

  const { enqueue } = useQueue();
  const loadError = useTaskLoad(taskId, ds, dispatch);
  useCommit(state, dispatch, feedback, enqueue);

  const handleScan = useCallback(
    (code: string) => {
      setNotice(null);
      logEvent('scan', code, { step: state.step, lineId: state.lineId });
      dispatch({ type: 'SCAN', code, now: performance.now(), commitKey: crypto.randomUUID() });
    },
    [state.step, state.lineId],
  );

  const scanner = useScanner({
    allowManualBarcode: ALLOW_MANUAL_BARCODE,
    onScan: handleScan,
    onManualRejected: () => setNotice(ru.manualInputDisabled),
    onCameraError: setNotice,
  });

  const prevStep = useRef(state.step);
  const prevError = useRef(state.error);
  useEffect(() => {
    if (state.step !== prevStep.current) {
      logEvent('step', state.step, { lineId: state.lineId });
    }
    if (state.error && state.error !== prevError.current) {
      feedback.error();
      logEvent('error', state.error.message, { code: state.error.code });
    } else if (!state.error && state.step !== prevStep.current && state.step !== 'COMMIT') {
      feedback.success();
    }
    prevStep.current = state.step;
    prevError.current = state.error;
  }, [state.step, state.error, state.lineId, feedback]);

  const line = currentLine(state);
  const canAct = Boolean(line) && state.step !== 'COMMIT' && state.step !== 'TASK_DONE';
  const qtyEditable =
    Boolean(line) && (state.step === 'ENTER_QTY' || state.step === 'SCAN_DEST_CELL');

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (dialog.kind !== 'none') return;
      if (e.key === 'Escape') {
        e.preventDefault();
        dispatch({ type: 'BACK' });
      } else if (e.key === 'F2') {
        e.preventDefault();
        if (qtyEditable) setDialog({ kind: 'qty' });
      } else if (e.key === 'F4') {
        e.preventDefault();
        if (canAct) setDialog({ kind: 'reason', purpose: 'skip' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog.kind, qtyEditable, canAct]);

  useEffect(() => {
    if (!scanner.cameraScanning && dialog.kind === 'none') inputRef.current?.focus();
  }, [state.step, state.lineId, scanner.cameraScanning, dialog.kind]);

  const handleQtyKeyDown = useCallback((e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    dispatch({
      type: 'CONFIRM_QTY',
      qty: Number(e.currentTarget.value),
      commitKey: crypto.randomUUID(),
    });
  }, []);

  const closeDialog = useCallback(() => setDialog({ kind: 'none' }), []);

  const confirmQty = useCallback(
    (qty: number) => {
      closeDialog();
      dispatch({ type: 'CONFIRM_QTY', qty, commitKey: crypto.randomUUID() });
    },
    [closeDialog],
  );

  const confirmReason = useCallback(
    (reason: ShortageReason) => {
      if (dialog.kind !== 'reason') return;
      if (dialog.purpose === 'shortage') {
        logEvent('action', 'shortage', { lineId: state.lineId, qty: dialog.qty, reason });
        dispatch({
          type: 'SHORTAGE',
          qty: dialog.qty ?? 0,
          reason,
          commitKey: crypto.randomUUID(),
        });
      } else {
        logEvent('action', 'skip', { lineId: state.lineId, reason });
        dispatch({ type: 'SKIP', reason, commitKey: crypto.randomUUID() });
      }
      closeDialog();
    },
    [dialog, state.lineId, closeDialog],
  );

  const stepperItems = useMemo(() => buildStepperItems(state), [state]);

  if (scanner.cameraScanning) {
    return (
      <div className={styles.cameraOverlay}>
        <button className={styles.cameraCancel} onClick={() => void scanner.stopCamera()}>
          {ru.cameraScanCancel}
        </button>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={styles.center}>
        <p className={styles.errorText}>{loadError}</p>
        <button className={styles.secondaryButton} onClick={() => navigate('/')}>
          {ru.back}
        </button>
      </div>
    );
  }

  if (!state.task) {
    return (
      <div className={styles.center}>
        <p>{ru.loading}</p>
      </div>
    );
  }

  if (state.step === 'TASK_DONE') {
    return <Summary task={state.task} ds={ds} onExit={() => navigate('/')} />;
  }

  const task = state.task;
  const closedCount = task.lines.filter((l) => l.status !== 'pending').length;
  const lineIndex = line ? task.lines.findIndex((l) => l.id === line.id) + 1 : 0;
  const remaining = line ? line.qtyPlanned - line.qtyPicked : 0;
  const destDisplay =
    task.destCellMode === 'per_task'
      ? (state.scannedDestCell ?? task.destCell ?? '—')
      : (state.scannedDestCell ?? '—');
  const scanLabel =
    state.step === 'SCAN_PRODUCT'
      ? ru.scanProduct
      : state.step === 'SCAN_SOURCE_CELL'
        ? ru.scanSourceCell
        : state.step === 'ENTER_QTY'
          ? ru.enterQty
          : line
            ? ru.scanDestCell
            : ru.scanTaskDestCell;

  return (
    <div className={styles.screen}>
      {feedback.flash && (
        <div className={feedback.flash === 'success' ? styles.flashSuccess : styles.flashError} />
      )}
      <Header
        task={task}
        lineIndex={lineIndex}
        destDisplay={destDisplay}
        closedCount={closedCount}
        sound={feedback.settings.sound}
        vibration={feedback.settings.vibration}
        onToggleSound={feedback.toggleSound}
        onToggleVibration={feedback.toggleVibration}
      />

      {line && <ProductCard line={line} />}

      <Stepper items={stepperItems} />

      {state.step === 'COMMIT' ? (
        <div className={styles.commitBox}>
          {!state.error && <p>{ru.committing}</p>}
          {state.error && (
            <>
              <p className={styles.errorText} role="alert">
                {state.error.message}
              </p>
              <button
                className={styles.secondaryButton}
                onClick={() => dispatch({ type: 'RETRY_COMMIT' })}
              >
                {ru.retry}
              </button>
            </>
          )}
        </div>
      ) : (
        <ScanField
          label={scanLabel}
          mode={state.step === 'ENTER_QTY' ? 'qty' : 'barcode'}
          qtyDefault={remaining}
          fieldKey={`${state.lineId ?? 'task'}-${state.step}`}
          inputRef={inputRef}
          onKeyDown={state.step === 'ENTER_QTY' ? handleQtyKeyDown : scanner.handleKeyDown}
          onPaste={scanner.handlePaste}
        />
      )}

      {(notice || (state.error && state.step !== 'COMMIT')) && (
        <div className={styles.banner} role="alert">
          {notice ?? state.error?.message}
        </div>
      )}

      <PickDialogs
        dialog={dialog}
        hasLine={Boolean(line)}
        qtyInitial={state.qty ?? remaining}
        remaining={remaining}
        onConfirmQty={confirmQty}
        onShortageQty={(qty) => setDialog({ kind: 'reason', purpose: 'shortage', qty })}
        onConfirmReason={confirmReason}
        onClose={closeDialog}
      />

      <Footer
        qtyEditable={qtyEditable}
        canAct={canAct}
        showCamera={scanner.cameraAvailable && state.step !== 'ENTER_QTY'}
        onBack={() => dispatch({ type: 'BACK' })}
        onQty={() => setDialog({ kind: 'qty' })}
        onShortage={() => setDialog({ kind: 'shortageQty' })}
        onSkip={() => setDialog({ kind: 'reason', purpose: 'skip' })}
        onCamera={() => void scanner.scanWithCamera()}
        onExit={() => navigate('/')}
      />
    </div>
  );
}