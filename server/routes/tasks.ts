import type { FastifyInstance } from 'fastify';
import { DEFAULT_OPERATOR_ID, finishTask, releaseTask, startTask } from '../../shared/picking';
import {
  getLock,
  getStartedAt,
  listTasks,
  loadTask,
  saveTask,
  setLock,
  setStartedAt,
  type Db,
} from '../db';
import { sendNotFound, sendOpError } from '../httpError';

export function registerTaskRoutes(app: FastifyInstance, db: Db): void {
  app.get('/api/tasks', async (req) => {
    const { status } = req.query as { status?: string };
    return listTasks(db, status ? status.split(',') : undefined);
  });

  app.get('/api/tasks/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const task = loadTask(db, id);
    if (!task) return sendNotFound(reply, `Задание ${id} не найдено`);
    return task;
  });

  app.post('/api/tasks/:id/start', async (req, reply) => {
    const { id } = req.params as { id: string };
    const { operatorId } = (req.body ?? {}) as { operatorId?: string };
    const task = loadTask(db, id);
    if (!task) return sendNotFound(reply, `Задание ${id} не найдено`);
    const operator = operatorId ?? DEFAULT_OPERATOR_ID;
    const result = startTask(task, operator, getLock(db, id));
    if (!result.ok) return sendOpError(reply, result.error);
    saveTask(db, result.value, operator);
    setStartedAt(db, id, new Date().toISOString());
    return result.value;
  });

  app.post('/api/tasks/:id/release', async (req, reply) => {
    const { id } = req.params as { id: string };
    const task = loadTask(db, id);
    if (!task) return sendNotFound(reply, `Задание ${id} не найдено`);
    const result = releaseTask(task);
    if (!result.ok) return sendOpError(reply, result.error);
    setLock(db, id, null);
    return result.value;
  });

  app.post('/api/tasks/:id/finish', async (req, reply) => {
    const { id } = req.params as { id: string };
    const task = loadTask(db, id);
    if (!task) return sendNotFound(reply, `Задание ${id} не найдено`);
    const result = finishTask(task, {
      startedAt: getStartedAt(db, id),
      finishedAt: new Date().toISOString(),
    });
    if (!result.ok) return sendOpError(reply, result.error);
    saveTask(db, result.value.task, null);
    return result.value;
  });
}