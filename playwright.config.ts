import { defineConfig } from '@playwright/test';
// E2E runs the production build against a dedicated test database with throwaway credentials.
// Real OAuth is never contacted: sign-in is exercised by seeding a session row (see e2e/smoke.spec.ts).
try { process.loadEnvFile('.env.test'); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
const database = process.env['TEST_DATABASE_URL'];
if (!database || !new URL(database).pathname.endsWith('_test')) throw new Error('Set TEST_DATABASE_URL to a database whose name ends in _test (see .env.test.example).');
const SESSION_SECRET = 'e2e-session-secret-0123456789abcdef';
// The spec files run in worker processes that import this module too, so they see the same values.
process.env['SESSION_SECRET'] = SESSION_SECRET;
process.env['DATABASE_URL'] = database;
export default defineConfig({
  testDir: 'e2e', workers: 1, use: { baseURL: 'http://localhost:3100' },
  webServer: { command: 'npm run build && npm start', url: 'http://localhost:3100/healthz', reuseExistingServer: false, timeout: 180_000, gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    env: { NODE_ENV: 'production', PORT: '3100', BASE_URL: 'http://localhost:3100', TRUST_PROXY: '1', SESSION_SECRET, DATABASE_URL: database,
      HCA_CLIENT_ID: 'e2e', HCA_CLIENT_SECRET: 'e2e', FILLOUT_FORM_URL: 'https://forms.fillout.com/t/e2e', FILLOUT_WEBHOOK_SECRET: 'e2e-webhook-secret-123456',
      ADMIN_IDS: 'e2e-admin', REVIEWER_IDS: '', LOG_LEVEL: 'warn' } },
});
