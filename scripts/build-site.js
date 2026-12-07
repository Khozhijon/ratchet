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
const rulesSource = `${rules.length} rules: the demo project's standards` + (trace.decision ? ' and decision D1 as Claude Code saved it in the session below.' : '.');
console.log(buildSite({ report, drift: drift(d), trace, rules, rulesSource, outDir: join(root, 'site') }));
