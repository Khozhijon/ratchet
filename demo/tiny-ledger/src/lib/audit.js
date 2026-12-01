import { store } from './store.js';
import { now } from './time.js';

// audit(action, details) records who changed what. Every route that changes data calls it.
export function audit(action, details = {}) {
  const entry = { at: now(), action, ...details };
  store.auditLog.push(entry);
  return entry;
}
