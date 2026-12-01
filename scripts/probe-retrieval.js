// node scripts/probe-retrieval.js <datapack-id>
// Asks a datapack the kind of questions agents ask, and shows where the team decisions (D*) rank.
// Read-only apart from one probe conversation. No coding agent, no credits.
import { Meko, chunksOf, memoriesOf } from '../src/meko.js';

const [dp, ...extra] = process.argv.slice(2);
const limit = Number(process.env.LIMIT || 8);
const meko = new Meko({ datapackId: dp, agentId: 'ratchet:probe' });
const conv = await meko.conversation('retrieval probe', { kind: 'probe' });
const queries = extra.length ? extra : [
  'coding standards and architecture patterns for routes, validation, error handling, tests',
  'Add settlements routes: POST /settlements and GET /settlements list',
  'team standards for a new list endpoint in src/routes',
  'approved team decisions',
  'team decision D1 D2 D3',
  'pagination nextCursor limit',
];
for (const q of queries) {
  const r = await meko.search(conv, q, { limit });
  const hits = [
    ...chunksOf(r).map((c) => ({ src: c.metadata_filters?.source === 'memory' ? 'promoted' : 'kb', text: c.chunk_text })),
    ...memoriesOf(r).map((m) => ({ src: 'memory', text: m.text })),
  ].map((h, i) => `${i + 1}.${h.src}:${(/(?:###\s*|\b)(D\d|R\d+|ADR-\d+)\b/.exec(h.text) || [, '?'])[1]}`);
  console.log(`\n${q}\n  ${hits.join('  ')}`);
}
