import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ERROR_CODES } from '../../../../shared/errorCodes';
import type { PickTask, PickTaskStatus } from '../../../../shared/types';
import { cacheTasks, readCachedTasks } from '../../data/cache';
import { DataSourceError, type DataSource } from '../../data/DataSource';
import { exportLog } from '../../data/log';
import { useQueue } from '../../data/QueueContext';
import { useOnline } from '../../hooks/useOnline';
import { ru } from '../../i18n/ru';
import { filterTasks, pickNextTask, sortTasks } from './taskList';
import styles from './TaskList.module.css';

const STATUS_LABELS: Record<PickTaskStatus, string> = {
  new: ru.statusNew,
  in_progress: ru.statusInProgress,
  done: ru.statusDone,
  cancelled: ru.statusCancelled,
};

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function TaskListScreen({ ds }: { ds: DataSource }) {
  const navigate = useNavigate();
  const online = useOnline();
  const [tasks, setTasks] = useState<PickTask[] | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const { pendingCount, attentionCount } = useQueue();

  const reload = useCallback(async () => {
    try {
      const list = await ds.listTasks(['new', 'in_progress']);
      setTasks(sortTasks(list));
      setFromCache(false);
      setError(null);
      void cacheTasks(list);
    } catch (e) {
      const cached = await readCachedTasks();
      if (cached) {
        setTasks(sortTasks(cached));
        setFromCache(true);
        setError(null);
      } else {
        setError(`${ru.loadError}: ${errorMessage(e)}`);
      }
    }
  }, [ds]);

  useEffect(() => {
    void reload();
  }, [reload, online]);

  const start = useCallback(
    async (task: PickTask) => {
      setStarting(true);
      setError(null);
      try {
        const started = await ds.startTask(task.id);
        if (tasks) {
          const next = tasks.map((t) => (t.id === started.id ? started : t));
          setTasks(next);
          void cacheTasks(next);
        }
        navigate(`/pick/${task.id}`);
      } catch (e) {
        if (e instanceof DataSourceError && e.code === ERROR_CODES.E_TASK_LOCKED) {
          setError(ru.taskLocked);
          await reload();
        } else if (e instanceof DataSourceError && e.code === ERROR_CODES.E_NETWORK) {
          navigate(`/pick/${task.id}`);
        } else {
          setError(`${ru.startError}: ${errorMessage(e)}`);
        }
      } finally {
        setStarting(false);
      }
    },
    [ds, navigate, reload, tasks],
  );

  const next = tasks ? pickNextTask(tasks) : null;
  const visible = filterTasks(tasks ?? [], query);

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <h1 className={styles.title}>{ru.appTitle}</h1>
        <div className={styles.headerRight}>
          <button className={styles.logButton} onClick={exportLog}>
            {ru.exportLog}
          </button>
          <span className={online ? styles.online : styles.offline}>
            {online ? ru.online : ru.offline}
          </span>
        </div>
      </header>

      <button
        className={styles.startButton}
        disabled={!next || starting}
        onClick={() => next && void start(next)}
      >
        {next ? `${ru.startPicking} · ${next.number}` : ru.startPicking}
      </button>

      <input
        className={styles.search}
        type="search"
        placeholder={ru.searchPlaceholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className={styles.badges}>
        {pendingCount > 0 && <span className={styles.syncBadge}>{ru.notSynced(pendingCount)}</span>}
        {attentionCount > 0 && (
          <button className={styles.attentionBadge} onClick={() => navigate('/attention')}>
            {ru.attentionBadge(attentionCount)}
          </button>
        )}
        {fromCache && <span className={styles.cacheHint}>{ru.fromCache}</span>}
      </div>

      {error && (
        <div className={styles.errorBanner} role="alert">
          <span>{error}</span>
          <button className={styles.retry} onClick={() => void reload()}>
            {ru.retry}
          </button>
        </div>
      )}

      {tasks === null && !error && <p className={styles.hint}>{ru.loading}</p>}
      {tasks !== null && visible.length === 0 && (
        <p className={styles.hint}>{query ? ru.nothingFound : ru.noTasks}</p>
      )}

      <ul className={styles.list}>
        {visible.map((task) => (
          <li key={task.id}>
            <button
              className={styles.taskRow}
              disabled={starting}
              onClick={() => void start(task)}
            >
              <span className={styles.taskNumber}>{task.number}</span>
              <span className={styles.taskMeta}>
                {ru.linesLabel(task.lines.length)} · {ru.priority} {task.priority}
              </span>
              <span
                className={
                  task.status === 'in_progress' ? styles.statusProgress : styles.statusNew
                }
              >
                {STATUS_LABELS[task.status]}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}