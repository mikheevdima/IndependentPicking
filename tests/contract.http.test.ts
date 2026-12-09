import { HttpDataSource } from '../client/src/data/HttpDataSource';
import { buildApp } from '../server/app';
import { openDb } from '../server/db';
import { runContractSuite } from './contractSuite';

runContractSuite('HttpDataSource', async () => {
  const db = openDb(':memory:');
  const app = buildApp({ db, latencyMs: 0, failRate: 0 });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const address = app.server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Не удалось определить порт тестового сервера');
  }
  return {
    ds: new HttpDataSource(`http://127.0.0.1:${address.port}`),
    dispose: async () => {
      await app.close();
      db.close();
    },
  };
});