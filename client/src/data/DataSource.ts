import type { PickConfirmation, PickTask, PickTaskStatus } from '../../../shared/types';
import type { ConfirmResult, TaskSummary } from '../../../shared/picking';

export type { ConfirmResult, TaskSummary };

export class DataSourceError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'DataSourceError';
  }
}

export interface DataSource {
  listTasks(statuses?: PickTaskStatus[]): Promise<PickTask[]>;
  getTask(taskId: string): Promise<PickTask>;
  startTask(taskId: string, operatorId?: string): Promise<PickTask>;
  releaseTask(taskId: string): Promise<PickTask>;
  confirm(taskId: string, confirmation: PickConfirmation): Promise<ConfirmResult>;
  finishTask(taskId: string): Promise<TaskSummary>;
}