import type { FastifyInstance } from 'fastify';
import { applyConfirmation } from '../../shared/picking';
import type { PickConfirmation } from '../../shared/types';
import {
  getLock,
  getStoredConfirmation,
  loadTask,
  saveTask,
  storeConfirmation,
  type Db,
} from '../db';
import { sendNotFound, sendOpError } from '../httpError';

const CONFIRMATION_SCHEMA = {
  type: 'object',
  required: [
    'idempotencyKey',
    'taskId',
    'lineId',
    'scannedBarcode',
    'scannedSourceCell',
    'scannedDestCell',
    'qty',
    'ts',
  ],
  properties: {
    idempotencyKey: { type: 'string', minLength: 1 },
    taskId: { type: 'string' },
    lineId: { type: 'string' },
    scannedBarcode: { type: 'string' },
    scannedSourceCell: { type: 'string' },
    scannedDestCell: { type: 'string' },
    qty: { type: 'number' },
    shortageReason: {
      type: 'string',
      enum: ['not_found', 'damaged', 'less_than_planned', 'other'],
    },
    operatorId: { type: 'string' },
    ts: { type: 'string' },
  },
} as const;

export function registerConfirmationRoutes(app: FastifyInstance, db: Db): void {
  app.post(
    '/api/tasks/:id/confirmations',
    { schema: { body: CONFIRMATION_SCHEMA } },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const confirmation = req.body as PickConfirmation;
      const task = loadTask(db, id);
      if (!task) return sendNotFound(reply, `Задание ${id} не найдено`);

      const stored = getStoredConfirmation(db, confirmation.idempotencyKey);
      if (stored) return stored;

      const result = applyConfirmation(task, confirmation, getLock(db, id));
      if (!result.ok) return sendOpError(reply, result.error);

      saveTask(db, result.value.task, getLock(db, id));
      storeConfirmation(db, confirmation.idempotencyKey, id, confirmation.lineId, result.value);
      return result.value;
    },
  );
}