import { seedTasks } from '../../../server/seed';
import {
  applyConfirmation,
  DEFAULT_OPERATOR_ID,
  finishTask,
  releaseTask,
  startTask,
  type ConfirmResult,
  type OpResult,
  type TaskSummary,
} from '../../../shared/picking';
import type { PickConfirmation, PickTask, PickTaskStatus } from '../../../shared/types';
import { DataSourceError, type DataSource } from './DataSource';

export class MockDataSource implements DataSource {
  private readonly tasks = new Map<string, PickTask>();
  private readonly locks = new Map<string, string>();
  private readonly confirmations = new Map<string, ConfirmResult>();
  private readonly startedAt = new Map<string, string>();

  constructor(
    private readonly latencyMs = 0,
    seed: PickTask[] = seedTasks,
  ) {
    for (const task of seed) this.tasks.set(task.id, structuredClone(task));
  }

  private async pause(): Promise<void> {
    if (this.latencyMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, this.latencyMs));
    }
  }

  private require(taskId: string): PickTask {
    const task = this.tasks.get(taskId);
    if (!task) {
      throw new DataSourceError('E_NOT_FOUND', 404, `Задание ${taskId} не найдено`);
    }
    return task;
  }

  private unwrap<T>(result: OpResult<T>): T {
    if (!result.ok) {
      const e = result.error;
      throw new DataSourceError(e.code, e.status, e.message, e.details);
    }
    return result.value;
  }

  async listTasks(statuses?: PickTaskStatus[]): Promise<PickTask[]> {
    await this.pause();
    const all = [...this.tasks.values()].sort(
      (a, b) => b.priority - a.priority || a.createdAt.localeCompare(b.createdAt),
    );
    const filtered = statuses ? all.filter((t) => statuses.includes(t.status)) : all;
    return structuredClone(filtered);
  }

  async getTask(taskId: string): Promise<PickTask> {
    await this.pause();
    return structuredClone(this.require(taskId));
  }

  async startTask(taskId: string, operatorId?: string): Promise<PickTask> {
    await this.pause();
    const operator = operatorId ?? DEFAULT_OPERATOR_ID;
    const task = this.unwrap(startTask(this.require(taskId), operator, this.locks.get(taskId) ?? null));
    this.tasks.set(taskId, task);
    this.locks.set(taskId, operator);
    if (!this.startedAt.has(taskId)) this.startedAt.set(taskId, new Date().toISOString());
    return structuredClone(task);
  }

  async releaseTask(taskId: string): Promise<PickTask> {
    await this.pause();
    const task = this.unwrap(releaseTask(this.require(taskId)));
    this.locks.delete(taskId);
    return structuredClone(task);
  }

  async confirm(taskId: string, confirmation: PickConfirmation): Promise<ConfirmResult> {
    await this.pause();
    this.require(taskId);
    const stored = this.confirmations.get(confirmation.idempotencyKey);
    if (stored) return structuredClone(stored);
    const result = this.unwrap(
      applyConfirmation(this.require(taskId), confirmation, this.locks.get(taskId) ?? null),
    );
    this.tasks.set(taskId, result.task);
    this.confirmations.set(confirmation.idempotencyKey, result);
    return structuredClone(result);
  }

  async finishTask(taskId: string): Promise<TaskSummary> {
    await this.pause();
    const summary = this.unwrap(
      finishTask(this.require(taskId), {
        startedAt: this.startedAt.get(taskId) ?? null,
        finishedAt: new Date().toISOString(),
      }),
    );
    this.tasks.set(taskId, summary.task);
    this.locks.delete(taskId);
    return structuredClone(summary);
  }
}