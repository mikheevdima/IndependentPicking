import { describe, expect, it } from 'vitest';
import { buildApp } from '../server/app';
import { openDb } from '../server/db';
import { ERROR_CODES } from '../shared/errorCodes';

describe('мок-сервер: env-флаги', () => {
  it('FAIL_RATE=1 принудительно возвращает 500 E_NETWORK', async () => {
    const app = buildApp({ db: openDb(':memory:'), latencyMs: 0, failRate: 1 });
    const res = await app.inject({ method: 'GET', url: '/api/tasks' });
    expect(res.statusCode).toBe(500);
    expect(res.json().error.code).toBe(ERROR_CODES.E_NETWORK);
    await app.close();
  });

  it('FAIL_RATE=0 отвечает нормально', async () => {
    const app = buildApp({ db: openDb(':memory:'), latencyMs: 0, failRate: 0 });
    const res = await app.inject({ method: 'GET', url: '/api/tasks' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toHaveLength(3);
    await app.close();
  });

  it('LATENCY_MS задерживает ответ', async () => {
    const app = buildApp({ db: openDb(':memory:'), latencyMs: 60, failRate: 0 });
    const start = Date.now();
    const res = await app.inject({ method: 'GET', url: '/api/tasks' });
    expect(res.statusCode).toBe(200);
    expect(Date.now() - start).toBeGreaterThanOrEqual(50);
    await app.close();
  });
});