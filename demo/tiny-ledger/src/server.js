import { createServer } from 'node:http';
import { handle } from './app.js';
import { log } from './lib/log.js';

const port = Number(process.env.PORT || 3000);
createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  let body = null;
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    body = undefined;
  }
  const out = await handle({ method: req.method, url: req.url, body });
  res.writeHead(out.status, { 'content-type': out.type || 'application/json' });
  res.end(typeof out.body === 'string' ? out.body : JSON.stringify(out.body));
}).listen(port, () => log('info', 'listening', { port }));
