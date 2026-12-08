// Re-scores the five tasks of the interrupted benchmark v4 run (Ratchet, run 2) from their commits,
// with the benchmark's own ground-truth checker. No Meko and no agent needed:
//   node scripts/rescore-v4.mjs
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { changeSince } from '../src/git.js';
import { checkChange, rulesInText } from '../src/rules.js';
import { decisionText } from '../src/bench.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const demo = join(root, 'demo');
const work = mkdtempSync(join(tmpdir(), 'ratchet-rescore-'));
const git = (...a) => execFileSync('git', ['-C', work, '-c', 'user.name=rescore', '-c', 'user.email=rescore@ratchet.local', ...a], { encoding: 'utf8' });

cpSync(join(demo, 'tiny-ledger'), work, { recursive: true, filter: (p) => !p.includes('/standards') && !p.endsWith('/.ratchet.json') && !p.includes('node_modules') });
git('init', '-q', '--template=');
git('add', '-A');
git('commit', '-qm', 'baseline');

const scenario = JSON.parse(readFileSync(join(demo, 'scenario-v4.json'), 'utf8'));
const active = ['01-coding-standards.md', '02-architecture-decisions.md', '03-api-conventions.md'].flatMap((f) =>
  rulesInText(readFileSync(join(demo, 'tiny-ledger', 'standards', f), 'utf8'), { kind: 'standard' }));
const sections = readFileSync(join(root, 'results/v4/ratchet-run2.patch'), 'utf8').split(/^=== task: .*\n/m).slice(1);
const toldTo = {};
let chances = 0;
let broken = 0;
sections.forEach((patch, i) => {
  const task = scenario.tasks[i];
  const base = git('rev-parse', 'HEAD').trim();
  writeFileSync(join(work, '.git', 'task.patch'), patch);
  git('apply', '--whitespace=nowarn', join(work, '.git', 'task.patch'));
  const violations = checkChange(active, changeSince(work, base));
  const cross = Object.keys(toldTo).filter((id) => toldTo[id] !== task.agent);
  const missed = cross.filter((id) => violations.some((v) => v.rule === id));
  chances += cross.length;
  broken += missed.length;
  console.log(`${task.id} (${task.agent}): violations ${violations.map((v) => v.rule).join(', ') || 'none'}; other agent's decisions to follow: ${cross.join(', ') || 'none'}; broken: ${missed.join(', ') || 'none'}`);
  git('add', '-A');
  git('commit', '-qm', task.id);
  if (task.decision) {
    toldTo[task.decision.id] = task.agent;
    active.push(...rulesInText(decisionText(task.decision), { kind: 'decision' }));
  }
});
console.log(`Run 2 with Ratchet, T1 to T${sections.length}: broken ${broken} of ${chances} chances.`);
rmSync(work, { recursive: true, force: true });
