import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { ERROR_CODES } from '../shared/errorCodes';
import type { Db } from './db';
import { registerTaskRoutes } from './routes/tasks';
import { registerConfirmationRoutes } from './routes/confirmations';

export interface AppOptions {
  db: Db;
  latencyMs?: number;
  failRate?: number;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function buildApp({ db, latencyMs = 200, failRate = 0 }: AppOptions): FastifyInstance {
  const app = Fastify();

  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/api/')) return;
    if (latencyMs > 0) await sleep(latencyMs);
    if (failRate > 0 && Math.random() < failRate) {
      await reply.code(500).send({
        error: {
          code: ERROR_CODES.E_NETWORK,
          message: 'Принудительная ошибка сервера (FAIL_RATE)',
          details: {},
        },
      });
    }
  });

  app.setErrorHandler<FastifyError>((error, _req, reply) => {
    const isValidation = Boolean(error.validation);
    reply.code(isValidation ? 400 : 500).send({
      error: {
        code: isValidation ? ERROR_CODES.E_QTY : ERROR_CODES.E_NETWORK,
        message: error.message,
        details: isValidation ? { validation: error.validation } : {},
      },
    });
  });

  registerTaskRoutes(app, db);
  registerConfirmationRoutes(app, db);
  return app;
}