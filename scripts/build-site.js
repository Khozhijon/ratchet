// node scripts/build-site.js [results/report.json]  ->  site/index.html (run scripts/fill-readme.js first)
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite, loadJson } from '../src/site.js';
import { drift } from '../src/init.js';
import { rulesInText } from '../src/rules.js';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const report = loadJson(process.argv[2] || join(root, 'results', 'report.json')); // from scripts/fill-readme.js
// The drift table is computed from the demo's two rules files as the "before" team has them.
const d = mkdtempSync(join(tmpdir(), 'ratchet-drift-'));
writeFileSync(join(d, 'CLAUDE.md'), readFileSync(join(root, 'demo/tiny-ledger/standards/01-coding-standards.md'), 'utf8'));
writeFileSync(join(d, 'AGENTS.md'), readFileSync(join(root, 'demo/silo/AGENTS.md'), 'utf8'));
const traceFile = join(root, 'results', 'trace.json');
let trace = { steps: [] };
try { trace = loadJson(traceFile); } catch {}
// The in-page checker runs the demo team's standards plus the decision from the traced session.
const standards = join(root, 'demo/tiny-ledger/standards');
const rules = readdirSync(standards).filter((f) => f.endsWith('.md')).sort()
  .flatMap((f) => rulesInText(readFileSync(join(standards, f), 'utf8'), { kind: 'knowledge', id: f }));
rules.push(...rulesInText(trace.decision || '', { kind: 'memory', id: 'the decision Claude Code saved in the session below' }));
// A finding on the page explains the rule in its own words instead of showing the pattern.
const prose = {};
for (const f of readdirSync(standards).filter((x) => x.endsWith('.md'))) {
  for (const section of readFileSync(join(standards, f), 'utf8').split(/^(?=### )/m)) {
    const m = /^### +([A-Z]+\d+)\b.*\n([\s\S]*?)\nratchet-check:/.exec(section);
    if (m) prose[m[1]] = m[2];
  }
}
prose.D1 = (trace.decision || '').split('\nratchet-check:')[0].replace(/^D1: /, '');
for (const r of rules) if (prose[r.id]) r.message = prose[r.id].replace(/`/g, '').replace(/\s+/g, ' ').trim();
const rulesSource = `${rules.length} rules: the demo project's standards` + (trace.decision ? ' and decision D1 as Claude Code saved it in the session below.' : '.');
const review = readFileSync(join(root, 'results/review-blocked.md'), 'utf8');
const shots = ['meko-knowledge.png', 'meko-review.png', 'meko-kiro.png'].map((f) => join(root, 'notes/img', f));
console.log(buildSite({ report, drift: drift(d), trace, rules, rulesSource, review, shots, outDir: join(root, 'site') }));
