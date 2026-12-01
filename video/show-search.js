// node video/show-search.js "<query>" [limit]   (run inside a project that ran `ratchet init`)
// Makes the same context_search call an agent's pointer file asks for first, and prints what
// comes back: the source of each hit and its first lines. Read-only apart from one conversation.
import { readFileSync } from 'node:fs';
import { Meko, chunksOf, memoriesOf } from '../src/meko.js';

const [query = 'team decision log', limit = '20'] = process.argv.slice(2);
const cfg = JSON.parse(readFileSync('.ratchet.json', 'utf8'));
const meko = new Meko({ datapackId: cfg.datapack_id, agentId: 'kiro-cli' });
const conv = await meko.conversation('agent start: decisions first', { kind: 'demo' });
const r = await meko.search(conv, query, { limit: Number(limit) });
const hits = [
  ...chunksOf(r).map((c) => ({ src: c.metadata_filters?.source === 'memory' ? 'promoted memory' : 'knowledge', text: c.chunk_text })),
  ...memoriesOf(r).map((m) => ({ src: 'memory', text: m.text })),
];
console.log(`context_search "${query}" -> ${hits.length} hit(s)`);
for (const h of hits) {
  console.log(`\n[${h.src}]`);
  for (const line of String(h.text).split('\n').filter((l) => l.trim() && !l.startsWith('ratchet-check')).slice(0, 6)) console.log('  ' + line.slice(0, 96));
}
