// node scripts/probe-decision-log.js
// End to end on real Meko, no coding agent: codify a fresh copy of tiny-ledger, propose + approve
// the three v2 decisions, rebuild the decision log after each, then run the pointer's fixed query
// and a generic one, and show which decisions come back.
import { cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Meko, chunksOf } from '../src/meko.js';
import { codify } from '../src/init.js';
import { proposeDecision, approveDecisions, publishDecisionLog } from '../src/learn.js';
import { loadScenario } from '../src/bench.js';

const demo = new URL('../demo', import.meta.url).pathname;
const work = mkdtempSync(join(tmpdir(), 'ratchet-probe-'));
cpSync(join(demo, 'tiny-ledger'), work, { recursive: true });
const meko = new Meko({ agentId: 'ratchet:probe' });
const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
await codify(meko, { cwd: work, project: `tiny-ledger-probe-${stamp}`, log: console.log });
const conv = await meko.conversation('decision log probe', { kind: 'probe' });
const ask = async (q) => {
  const r = await meko.search(conv, q, { limit: 20 });
  const found = new Set();
  for (const c of chunksOf(r)) for (const m of c.chunk_text.matchAll(/\b(D\d):/g)) found.add(m[1]);
  return `${q} -> ${[...found].sort().join(',') || 'none'} (${chunksOf(r).length} chunks)`;
};
for (const t of loadScenario(demo).tasks.filter((t) => t.decision)) {
  const { memoryId } = await proposeDecision(meko, { ...t.decision, conversationId: conv, by: t.agent });
  await approveDecisions(meko, conv, [memoryId]);
  const p = await publishDecisionLog(meko, conv, { log: console.log });
  console.log(`after ${t.decision.id}: log has ${p.count}; ${await ask('team decision log')}`);
}
console.log(await ask('coding standards and architecture patterns for routes, validation, error handling, tests'));
console.log(`datapack ${meko.datapackId}`);
