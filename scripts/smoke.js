// End-to-end check against a running Meko: codify a copy of the demo, learn and approve a
// decision, review a change that breaks rules, and print what Meko returned.
// node scripts/smoke.js
import { cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Meko } from '../src/meko.js';
import { codify, writeStubs } from '../src/init.js';
import { review } from '../src/review.js';
import { proposeDecision, approveDecisions } from '../src/learn.js';
import { git } from '../src/git.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(tmpdir(), 'ratchet-smoke-'));
cpSync(join(root, 'demo/tiny-ledger'), dir, { recursive: true });
git(dir, 'init', '-q');
git(dir, 'config', 'user.email', 's@s');
git(dir, 'config', 'user.name', 's');
git(dir, 'add', '-A');
git(dir, 'commit', '-q', '-m', 'base');

const meko = new Meko({ agentId: 'ratchet:smoke' });
const show = (label, x) => console.log(`\n== ${label}\n${JSON.stringify(x, null, 2).slice(0, 2500)}`);
show('initialize', await meko.init());
const tools = await meko.rpc('tools/list', {});
console.log('tools:', tools.tools.map((t) => t.name).join(', '));
const stamp = Date.now().toString(36);
const cfg = await codify(meko, { cwd: dir, project: `smoke-${stamp}`, log: console.log });
show('codify', cfg);
writeStubs(dir, cfg);
const conv = await meko.conversation('smoke session');
show('search R2', await meko.search(conv, 'logging rules for src/routes/members.js console'));
const d = await proposeDecision(meko, { id: 'D1', title: 'Ids come from newId()', text: 'Every id is made by newId(prefix) from src/lib/id.js. Never randomUUID.', check: { files: 'src/**/*.js', exclude: 'src/lib/id.js', forbid: 'randomUUID' }, conversationId: conv });
show('proposed', d);
writeFileSync(join(dir, 'src/routes/members.js'), `import { randomUUID } from 'node:crypto';\nimport { send } from '../lib/send.js';\nexport const routes = [{ method: 'GET', path: '/members', handler: async () => { console.log('hi'); return send(200, { items: [randomUUID()] }); } }];\n`);
const r1 = await review(meko, { cwd: dir, title: 'smoke before approval' });
console.log(r1.report);
show('approve', await approveDecisions(meko, conv, [d.memoryId]));
await new Promise((r) => setTimeout(r, 3000));
const r2 = await review(meko, { cwd: dir, title: 'smoke after approval' });
console.log(r2.report);
show('metrics', await meko.metrics());
show('conversation via REST', await meko.rest(`/datapacks/${meko.datapackId}/conversations/${r2.conversationId}`).catch((e) => String(e)));
console.log('\nSMOKE-DONE', dir);
