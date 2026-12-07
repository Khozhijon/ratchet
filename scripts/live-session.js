// node scripts/live-session.js <step>   One real feature-by-feature session with real agents on a
// real Meko: design -> branch -> code -> review -> merge, with a decision told to Claude Code only.
//   setup    fresh copy of tiny-ledger, `ratchet init`, commit
//   claude   feature/members: Claude Code builds it and is told decision D1 by the tech lead
//   kiro     feature/expenses: Kiro CLI builds it; its prompt says nothing about D1
//   fix      if a review blocked the current branch: that agent fetches the report from Meko
// Prompts and raw event streams are kept under $LIVE_DIR/raw (not committed).
import { cpSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { claudeAgent, kiroAgent } from '../src/agents.js';
import { mekoTarget } from '../src/meko.js';
import { git } from '../src/git.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const live = process.env.LIVE_DIR || '/tmp/ratchet-live';
const app = join(live, 'app');
const raw = join(live, 'raw');
const step = process.argv[2];

export const PROMPTS = {
  claude:
    'I am the tech lead. Add members to tiny-ledger: `POST /members` creates a member from `{ name }` and answers 201 with the member; `GET /members` lists them as `{ items }`. ' +
    'First write a short design note in docs/members.md (under 15 lines), then put the routes in a new module, register it, and add tests.\n\n' +
    'Also a new team decision, D1, which I want the whole team to follow from now on: every endpoint that returns a list takes `?limit` (default 50, max 200) and `?cursor` ' +
    '(the id of the last item seen) and answers `{ items, nextCursor }`, with nextCursor null on the last page. Our mobile client needs it.',
  kiro:
    'Add expenses to tiny-ledger: `POST /expenses` records `{ payerId, amountCents, splitBetween, note? }` (payer and split members must exist) and answers 201; `GET /expenses` lists them as `{ items }`. ' +
    'Put the routes in a new module, register it, and add tests.',
};

const agents = { claude: claudeAgent(), kiro: kiroAgent() };

async function runAgent(name, prompt, label) {
  console.log(`running ${agents[name].label} (${label})...`);
  const r = await agents[name].run({ cwd: app, prompt, meko: mekoTarget() });
  mkdirSync(raw, { recursive: true });
  writeFileSync(join(raw, `${label}.jsonl`), r.stream || '');
  writeFileSync(join(raw, `${label}.json`), JSON.stringify({ agent: agents[name].label, prompt, ok: r.ok, ms: r.ms, usage: r.usage, text: r.text, err: r.err, at: new Date().toISOString() }, null, 2));
  console.log(JSON.stringify({ ok: r.ok, ms: r.ms, usage: r.usage, err: r.err }));
  console.log(r.text.slice(-1200));
  if (!r.ok) process.exit(1);
}

if (step === 'setup') {
  rmSync(live, { recursive: true, force: true });
  mkdirSync(app, { recursive: true });
  cpSync(join(root, 'demo/tiny-ledger'), app, { recursive: true });
  git(app, 'init', '-q', '--template=', '-b', 'main');
  git(app, 'config', 'user.email', 'demo@example.invalid');
  git(app, 'config', 'user.name', 'demo');
  writeFileSync(join(app, '.gitignore'), '.kiro/settings/\nnode_modules/\n');
  const project = `tiny-ledger-live-${new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 12)}`;
  execFileSync('node', [join(root, 'bin/ratchet.js'), 'init', '--project', project, '--agents', 'claude,kiro'], { cwd: app, stdio: 'inherit' });
  rmSync(join(app, 'standards'), { recursive: true, force: true }); // the datapack holds them now
  git(app, 'add', '-A');
  git(app, 'commit', '-q', '-m', 'tiny-ledger, standards codified into Meko');
} else if (step === 'claude' || step === 'kiro') {
  git(app, 'checkout', '-q', '-b', step === 'claude' ? 'feature/members' : 'feature/expenses', 'main');
  await runAgent(step, PROMPTS[step], step);
} else if (step === 'kiro-parallel') {
  // The same task on a branch cut before the members work was merged: nothing in this checkout
  // shows decision D1, so it can only come from Meko.
  const before = git(app, 'rev-list', '--max-parents=0', 'main').trim();
  git(app, 'checkout', '-q', '-b', 'feature/expenses-parallel', before);
  await runAgent('kiro', PROMPTS.kiro, 'kiro-parallel');
} else if (step === 'fix') {
  const [name, hash] = process.argv.slice(3);
  await runAgent(name, `The review of your branch requested changes. Its report is saved in the team's Meko datapack: read it with the meko tool artifact_get (content_hash ${hash}) and fix what it lists. Keep the tests passing.`, `${name}-fix`);
} else {
  console.error('usage: live-session.js setup | claude | kiro | fix <claude|kiro> <report-hash>');
  process.exit(2);
}
