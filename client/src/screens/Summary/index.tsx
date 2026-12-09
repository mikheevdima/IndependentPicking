import { useCallback, useState } from 'react';
import { ERROR_CODES } from '../../../../shared/errorCodes';
import type { PickTask } from '../../../../shared/types';
import { DataSourceError, type DataSource, type TaskSummary } from '../../data/DataSource';
import { logEvent } from '../../data/log';
import { useQueue } from '../../data/QueueContext';
import { ru } from '../../i18n/ru';
import { summaryCounts } from './counts';
import { durationMs, formatDuration } from './duration';
import styles from './Summary.module.css';

interface SummaryProps {
  task: PickTask;
  ds: DataSource;
  onExit: () => void;
}

export function Summary({ task, ds, onExit }: SummaryProps) {
  const [summary, setSummary] = useState<TaskSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const { taskPendingCount } = useQueue();
  const pendingSync = taskPendingCount(task.id);
  const counts = summaryCounts(summary?.task ?? task);

  const finish = useCallback(async () => {
    setFinishing(true);
    setError(null);
    try {
      const result = await ds.finishTask(task.id);
      logEvent('action', 'finish', { taskId: task.id });
      setSummary(result);
    } catch (e) {
      logEvent('error', 'finish failed', {
        taskId: task.id,
        code: e instanceof DataSourceError ? e.code : ERROR_CODES.E_NETWORK,
      });
      setError(`${ru.finishError}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setFinishing(false);
    }
  }, [ds, task.id]);

  const ms = summary ? durationMs(summary.startedAt, summary.finishedAt) : null;

  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>{summary ? ru.taskFinished : ru.summaryTitle}</h1>
      <div className={styles.taskNumber}>{task.number}</div>
      <ul className={styles.rows}>
        <li>
          <span>{ru.totalLines}</span>
          <span>{counts.totalLines}</span>
        </li>
        <li>
          <span>{ru.pickedLines}</span>
          <span className={styles.good}>{counts.pickedLines}</span>
        </li>
        <li>
          <span>{ru.shortLines}</span>
          <span className={styles.warn}>{counts.shortLines}</span>
        </li>
        <li>
          <span>{ru.skippedLines}</span>
          <span className={styles.warn}>{counts.skippedLines}</span>
        </li>
        <li>
          <span>{ru.qtyTotal}</span>
          <span>
            {counts.qtyPicked} / {counts.qtyPlanned}
          </span>
        </li>
        {ms !== null && (
          <li>
            <span>{ru.duration}</span>
            <span>{formatDuration(ms)}</span>
          </li>
        )}
      </ul>
      {error && (
        <div className={styles.banner} role="alert">
          {error}
        </div>
      )}
      {summary ? (
        <button className={styles.primary} onClick={onExit}>
          {ru.toList}
        </button>
      ) : (
        <>
          {pendingSync > 0 && <p className={styles.syncHint}>{ru.waitingSync(pendingSync)}</p>}
          <button
            className={styles.primary}
            disabled={finishing || pendingSync > 0}
            onClick={() => void finish()}
          >
            {finishing ? ru.finishing : ru.finishTask}
          </button>
          <button className={styles.secondary} onClick={onExit}>
            {ru.back}
          </button>
        </>
      )}
    </div>
  );
}