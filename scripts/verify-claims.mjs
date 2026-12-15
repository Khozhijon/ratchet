// Recomputes the benchmark numbers in README.md from the raw result files and fails on any that
// differ. No Meko and no agent needed:  node scripts/verify-claims.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildReport, renderReportMd } from '../src/report.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => readFileSync(root + f, 'utf8');
const readme = read('README.md');
const flat = readme.replace(/\s+/g, ' ');
let checked = 0;
const wrong = [];
const claim = (text) => {
  checked++;
  if (!flat.includes(text.replace(/\s+/g, ' '))) wrong.push(text);
};

// The three set-ups of the 1 Dec runs: every row of the summary table and of the per-task tables.
const rep = buildReport(root, JSON.parse(read('results/report-sources.json')));
for (const line of renderReportMd(rep).split('\n').filter((l) => l.startsWith('|') && !l.startsWith('|---'))) claim(line);
const [silo, v01, v02] = rep.arms.map((a) => a.totals);
claim(`${silo.crossAgentDecisionViolations} times of ${rep.chances}`);
claim(`**${v01.crossAgentDecisionViolations} of ${rep.chances}**`);
claim(`**${v02.crossAgentDecisionViolations} of ${rep.chances}**`);
claim(`rework rounds down from ${silo.reworkRounds} to ${v02.reworkRounds}`);
claim(`${Math.round((v02.inputTokens / silo.inputTokens - 1) * 100)}% more Claude Code input tokens`);
claim(`${Math.round((v02.credits / silo.credits - 1) * 100)}% more Kiro credits`);

// The 8 Dec run against one shared rules file: two shared runs, one Ratchet run, plus the five
// finished tasks of the interrupted Ratchet run, re-scored from their commits.
const v4 = JSON.parse(read('results/v4/bench-2026-12-08-08-20.json')).results;
const shared = v4.filter((r) => r.condition === 'shared');
const ratchet = v4.filter((r) => r.condition === 'meko');
const sum = (list, key) => list.reduce((n, r) => n + r.totals[key], 0);
const rescored = execFileSync('node', [root + 'scripts/rescore-v4.mjs'], { encoding: 'utf8' }).match(/broken (\d+) of (\d+) chances/);
claim(`**${sum(shared, 'crossAgentDecisionViolations')} / ${shared.length * 7}**`);
claim(`**${sum(ratchet, 'crossAgentDecisionViolations') + Number(rescored[1])} / ${ratchet.length * 7 + Number(rescored[2])}**`);
claim(`about ${(sum(ratchet, 'inputTokens') / ratchet.length / (sum(shared, 'inputTokens') / shared.length)).toFixed(1)} times the Claude Code input tokens`);

for (const w of wrong) console.log(`NOT IN README: ${w}`);
console.log(`${checked - wrong.length} of ${checked} benchmark claims match the raw results.`);
process.exit(wrong.length ? 1 : 0);
