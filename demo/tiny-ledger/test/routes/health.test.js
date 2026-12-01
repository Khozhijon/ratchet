import { test } from 'node:test';
import assert from 'node:assert/strict';
import { call, fresh } from '../helpers.js';

test('GET /health answers ok with the time', async () => {
  fresh();
  const r = await call('GET', '/health');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, at: '2026-12-01T12:00:00.000Z' });
});
