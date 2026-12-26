import { readFile } from 'node:fs/promises';
import { createHandler } from '../src/services/handler.mjs';
import { createStorage } from '../src/services/storage.mjs';

async function configure() {
  const {
    ANNUAL_SERVICE_ORIGIN: origin, ANNUAL_RATE_SECRET: rateSecret,
    ANNUAL_DB_HOST: host, ANNUAL_DB_USER: user, ANNUAL_DB_PASSWORD: password,
    ANNUAL_DB_NAME: database,
  } = process.env;
  const config = {
    origin, rateSecret,
    loopback: process.env.ANNUAL_LOOPBACK === 'on',
    compare: process.env.ANNUAL_COMPARE === 'on',
    publish: process.env.ANNUAL_PUBLISH === 'on',
  };
  if (origin && host && user && password && database && rateSecret?.length >= 32) {
    const url = new URL(origin);
    if (url.protocol === 'https:' && origin === url.origin && /^[a-z0-9.-]+\.psdb\.cloud$/u.test(host)) {
      const { createPool } = await import('mysql2/promise');
      const db = createPool({
        host, user, password, database, connectionLimit: 2, connectTimeout: 5000,
        ssl: { rejectUnauthorized: true, verifyIdentity: true },
      });
      const pageTemplate = await readFile(new URL('../web/public.html', import.meta.url), 'utf8');
      return createHandler({ store: createStorage(db), config, pageTemplate });
    }
  }
  return createHandler({ config });
}

let handler;
export default {
  async fetch(request) {
    try {
      handler ??= configure();
      return await (await handler)(request);
    } catch {
      return new Response('Service unavailable.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
  },
};
