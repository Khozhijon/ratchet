import { randomBytes } from 'node:crypto';
import { now } from './time.js';

// newId(prefix) gives a sortable id: a time part then random bytes, e.g. exp_0mf3k2a1b9c8d7e6.
let seq = 0;
export function newId(prefix) {
  const t = Date.parse(now()).toString(36).padStart(9, '0');
  const r = randomBytes(4).toString('hex');
  return `${prefix}_${t}${(seq++ % 1296).toString(36).padStart(2, '0')}${r}`;
}
