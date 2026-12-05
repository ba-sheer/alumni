import { defineConfig } from 'vitest/config';
// Test-only configuration: never reads .env. TEST_DATABASE_URL comes from the shell, CI, or .env.test.
try { process.loadEnvFile('.env.test'); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'], fileParallelism: false,
    env: {
      NODE_ENV: 'test', BASE_URL: 'http://localhost:3000', SESSION_SECRET: 'test-session-secret-0123456789abcdef',
      // Unit tests never connect; the integration suite refuses to start without a real TEST_DATABASE_URL.
      DATABASE_URL: process.env['TEST_DATABASE_URL'] ?? 'postgres://alumni:alumni@localhost:5433/alumni_test', TRUST_PROXY: '1',
      HCA_CLIENT_ID: 'test', HCA_CLIENT_SECRET: 'test', FILLOUT_FORM_URL: 'https://forms.fillout.com/t/test',
      FILLOUT_WEBHOOK_SECRET: 'test-webhook-secret-123456', ADMIN_IDS: 'admin1', REVIEWER_IDS: 'rev1', LOG_LEVEL: 'silent',
    },
  },
});
