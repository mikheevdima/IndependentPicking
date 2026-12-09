import { useEffect, useState, type Dispatch } from 'react';
import { useNavigate } from 'react-router-dom';
import { ERROR_CODES } from '../../../shared/errorCodes';
import { cacheTask, readCachedTask } from '../data/cache';
import { DataSourceError, type DataSource } from '../data/DataSource';
import type { PickAction } from '../domain/pickMachine';
import { ru } from '../i18n/ru';

export function useTaskLoad(
  taskId: string | undefined,
  ds: DataSource,
  dispatch: Dispatch<PickAction>,
): string | null {
  const navigate = useNavigate();
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!taskId) return;
    let cancelled = false;
    (async () => {
      try {
        let task = await ds.getTask(taskId);
        if (task.status === 'new') task = await ds.startTask(taskId);
        if (cancelled) return;
        if (task.status === 'done' || task.status === 'cancelled') {
          setLoadError(ru.taskAlreadyDone);
          return;
        }
        void cacheTask(task);
        dispatch({ type: 'TASK_LOADED', task });
      } catch (e) {
        if (cancelled) return;
        if (e instanceof DataSourceError && e.code === ERROR_CODES.E_TASK_LOCKED) {
          navigate('/', { replace: true });
          return;
        }
        const cached = await readCachedTask(taskId);
        if (cached && cached.status === 'in_progress') {
          dispatch({ type: 'TASK_LOADED', task: cached });
          return;
        }
        setLoadError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [taskId, ds, dispatch, navigate]);

  return loadError;
}