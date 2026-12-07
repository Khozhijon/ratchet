import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Meko } from '../src/meko.js';
import { runCondition, renderResults } from '../src/bench.js';
import { fakeMeko } from './fake-meko.js';
import { scriptedAgent } from './scripted-agent.js';

const demoDir = new URL('../demo', import.meta.url).pathname;

test('silo: the decision Claude Code learned in T1 never reaches Kiro in T2', async () => {
  const agents = { claude: scriptedAgent('claude'), kiro: scriptedAgent('kiro') };
  const r = await runCondition({ demoDir, agents, condition: 'silo', tasks: ['T1', 'T2'], scenario: 'scenario-v1.json' });
  const [t1, t2] = r.rows;
  assert.equal(t1.decisionStated, 'D1');
  assert.deepEqual(t1.firstPassViolations, []);
  assert.deepEqual(t2.firstPassViolations.map((v) => v.rule), ['D1']);
  assert.equal(t2.reworkRounds, 1);
  assert.equal(t2.finalViolations.length, 0);
  assert.equal(r.totals.decisionViolationsFirstPass, 1);
  assert.deepEqual(t2.crossAgentDecisionViolations, ['D1'], 'D1 was told to Claude Code, broken by Kiro');
  assert.equal(r.totals.crossAgentDecisionViolations, 1);
});

test('meko: the same decision, saved once and approved, is followed by Kiro without being told', async () => {
  const f = fakeMeko();
  const factory = () => new Meko({ transport: f.transport, upload: f.upload, rest: f.rest });
  const shared = factory();
  const agents = { claude: scriptedAgent('claude', shared), kiro: scriptedAgent('kiro', shared) };
  const r = await runCondition({ demoDir, agents, condition: 'meko', mekoFactory: () => { const m = factory(); shared.datapackId = ''; return new Proxy(m, { set(t, k, v) { t[k] = v; if (k === 'datapackId') shared.datapackId = v; return true; } }); }, mekoTarget: { url: 'http://fake', token: 't' }, tasks: ['T1', 'T2'], scenario: 'scenario-v1.json' });
  const [t1, t2] = r.rows;
  assert.deepEqual(t2.firstPassViolations, []);
  assert.equal(t2.reworkRounds, 0);
  assert.ok(t1.mekoReview && t2.mekoReview.verdict === 'APPROVED');
  assert.ok(t2.mekoReview.rulesRetrieved.includes('D1'), 'the review found the promoted decision');
  assert.ok(f.state.chunks.some((c) => c.metadata_filters?.memory_id), 'D1 was promoted into shared knowledge');
  assert.ok(f.state.chunks.some((c) => /Team decision log/.test(c.chunk_text) && /D1: Ids come from newId/.test(c.chunk_text)), 'the decision log was rebuilt with D1');
  assert.ok(f.state.datapacks.some((d) => d.datapack_name.startsWith('ratchet/tiny-ledger-')));
  const md = renderResults([r]);
  assert.match(md, /Rule violations on first try/);
});

test('the v2 scenario: three decisions, each checkable, each tested on the other agent', async () => {
  const { loadScenario, decisionText } = await import('../src/bench.js');
  const { rulesInText } = await import('../src/rules.js');
  const sc = loadScenario(demoDir);
  const ds = sc.tasks.filter((t) => t.decision);
  assert.deepEqual(ds.map((t) => [t.decision.id, t.agent]), [['D1', 'claude'], ['D2', 'kiro'], ['D3', 'claude']]);
  for (const t of ds) assert.equal(rulesInText(decisionText(t.decision))[0].id, t.decision.id);
  for (const t of sc.tasks) assert.ok(!/paginat|nextCursor|deletedAt|soft|docs/i.test(t.prompt), `${t.id} prompt must not mention a decision`);
});
