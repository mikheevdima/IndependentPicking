import { ERROR_CODES } from '../../../shared/errorCodes';
import type { PickConfirmation, PickTask, PickTaskStatus } from '../../../shared/types';
import type { ApiErrorBody } from '../../../shared/types';
import {
  DataSourceError,
  type ConfirmResult,
  type DataSource,
  type TaskSummary,
} from './DataSource';

export class HttpDataSource implements DataSource {
  constructor(private readonly baseUrl: string) {}

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new DataSourceError(ERROR_CODES.E_NETWORK, 0, 'Сервер недоступен');
    }
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const error = (data as ApiErrorBody | null)?.error;
      throw new DataSourceError(
        error?.code ?? ERROR_CODES.E_NETWORK,
        res.status,
        error?.message ?? `HTTP ${res.status}`,
        error?.details ?? {},
      );
    }
    return data as T;
  }

  listTasks(statuses?: PickTaskStatus[]): Promise<PickTask[]> {
    const query = statuses?.length ? `?status=${statuses.join(',')}` : '';
    return this.request<PickTask[]>('GET', `/api/tasks${query}`);
  }

  getTask(taskId: string): Promise<PickTask> {
    return this.request<PickTask>('GET', `/api/tasks/${taskId}`);
  }

  startTask(taskId: string, operatorId?: string): Promise<PickTask> {
    return this.request<PickTask>('POST', `/api/tasks/${taskId}/start`, { operatorId });
  }

  releaseTask(taskId: string): Promise<PickTask> {
    return this.request<PickTask>('POST', `/api/tasks/${taskId}/release`);
  }

  confirm(taskId: string, confirmation: PickConfirmation): Promise<ConfirmResult> {
    return this.request<ConfirmResult>('POST', `/api/tasks/${taskId}/confirmations`, confirmation);
  }

  finishTask(taskId: string): Promise<TaskSummary> {
    return this.request<TaskSummary>('POST', `/api/tasks/${taskId}/finish`);
  }
}