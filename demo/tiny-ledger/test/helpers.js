import { handle } from '../src/app.js';
import { resetStore } from '../src/lib/store.js';
import { setClock } from '../src/lib/time.js';

process.env.LEDGER_QUIET = '1';

export function fresh() {
  resetStore();
  setClock(() => new Date('2026-12-01T12:00:00Z'));
}

export const call = (method, url, body) => handle({ method, url, body });
