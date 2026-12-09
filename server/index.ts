import { buildApp } from './app';
import { openDb } from './db';

const port = Number(process.env.PORT ?? 3000);
const dbPath = process.env.DB_PATH ?? 'server/picking.db';
const latencyMs = Number(process.env.LATENCY_MS ?? 200);
const failRate = Number(process.env.FAIL_RATE ?? 0);

const db = openDb(dbPath);
const app = buildApp({ db, latencyMs, failRate });

app
  .listen({ port, host: '0.0.0.0' })
  .then(() => {
    app.log.info(
      `Мок-сервер запущен: http://localhost:${port} (db: ${dbPath}, latency: ${latencyMs} мс, failRate: ${failRate})`,
    );
  })
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });