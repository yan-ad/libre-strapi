import path from 'node:path';

import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { runInServer, scaffoldServerScript, stopAllServers } from '@strapi/tests-shared';

import { setupApp, type TestApp } from '../../helpers';

// Skipped: this fork removed the upstream audit logs, which are under the Enterprise license (see
// LIBRE.md). Enable these tests again when the fork has audit logs of its own.
describe.skip('Audit log content type', () => {
  let ctx: TestApp;

  const run = <T = unknown>(action: string, args?: Record<string, unknown>) =>
    runInServer<T>(ctx.server, 'admin-audit-log-content-type', action, args);

  beforeAll(async () => {
    ctx = await setupApp({
      name: 'admin-audit-log-content-type',
      scaffold(app) {
        scaffoldServerScript(app, path.join(__dirname, 'server/admin-audit-log-content-type.js'));
      },
    });
  });

  afterAll(stopAllServers);

  test('registers admin::audit-log', async () => {
    expect(await run('isContentTypeRegistered', { uid: 'admin::audit-log' })).toBe(true);
  });

  test('creates and persists the strapi_audit_logs table', async () => {
    expect(await run('hasTable', { name: 'strapi_audit_logs' })).toBe(true);

    const persistedTables = await run<Array<{ name: string }> | null>('persistedTables');

    expect(persistedTables ?? []).toContainEqual(
      expect.objectContaining({ name: 'strapi_audit_logs' })
    );
  });
});
