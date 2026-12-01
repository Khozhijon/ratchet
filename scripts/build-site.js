// node scripts/build-site.js [results/report.json]  ->  site/index.html (run scripts/fill-readme.js first)
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite, loadJson } from '../src/site.js';
import { drift } from '../src/init.js';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const report = loadJson(process.argv[2] || join(root, 'results', 'report.json')); // from scripts/fill-readme.js
// The drift table is computed from the demo's two rules files as the "before" team has them.
const d = mkdtempSync(join(tmpdir(), 'ratchet-drift-'));
writeFileSync(join(d, 'CLAUDE.md'), readFileSync(join(root, 'demo/tiny-ledger/standards/01-coding-standards.md'), 'utf8'));
writeFileSync(join(d, 'AGENTS.md'), readFileSync(join(root, 'demo/silo/AGENTS.md'), 'utf8'));
const traceFile = join(root, 'results', 'trace.json');
let trace = [];
try { trace = loadJson(traceFile); } catch {}
console.log(buildSite({ report, drift: drift(d), trace, outDir: join(root, 'site') }));
