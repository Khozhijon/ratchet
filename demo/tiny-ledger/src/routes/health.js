import { send } from '../lib/send.js';
import { now } from '../lib/time.js';

export const routes = [
  { method: 'GET', path: '/health', handler: async () => send(200, { ok: true, at: now() }) },
];
