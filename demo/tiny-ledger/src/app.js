import { routes } from './routes/index.js';
import { AppError } from './lib/errors.js';
import { log } from './lib/log.js';
import { send } from './lib/send.js';

// handle({method, url, body}) routes one request and returns {status, body}. No sockets, so tests
// call it directly.
export async function handle({ method, url, body }) {
  const u = new URL(url, 'http://ledger.local');
  for (const r of routes) {
    if (r.method !== method) continue;
    const params = matchPath(r.path, u.pathname);
    if (!params) continue;
    try {
      return await r.handler({ params, query: Object.fromEntries(u.searchParams), body });
    } catch (e) {
      if (e instanceof AppError) return send(e.status, { error: e.code, message: e.message });
      log('error', 'unhandled', { error: String(e) });
      return send(500, { error: 'internal' });
    }
  }
  return send(404, { error: 'no_route' });
}

export function matchPath(pattern, path) {
  const a = pattern.split('/');
  const b = path.split('/');
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}
