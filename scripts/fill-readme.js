// node scripts/fill-readme.js
// Writes the combined benchmark report (results/report-sources.json) into README.md between the
// RESULTS markers, and saves it as results/report.json for the site.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReport, renderReportMd } from '../src/report.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = JSON.parse(readFileSync(join(root, 'results/report-sources.json'), 'utf8'));
const rep = buildReport(root, spec);
writeFileSync(join(root, 'results/report.json'), JSON.stringify(rep, null, 2));
const [silo, v01, v02] = rep.arms.map((a) => a.totals);
const claudeCalls = rep.arms[1].runs.flatMap((r) => r.rows).filter((r) => r.agent === 'claude').reduce((n, r) => n + (r.agentMekoCalls || []).length, 0);
const metrics = rep.arms.slice(1).flatMap((a) => a.runs.map((r) => r.metrics).filter(Boolean));
const range = (xs) => `${Math.min(...xs)}-${Math.max(...xs)}%`;
const saved = range(metrics.map((m) => m.context_efficiency.saved_pct));
const relevant = range(metrics.map((m) => m.context_relevance.relevant_pct));

const block = `## Benchmark results

Six features, alternating Claude Code and Kiro CLI. After T1, T2 and T3 the team makes a new
decision that no file in the project shows yet. Does the *other* agent follow it? There are
${rep.chances} chances per set-up (7 task–decision pairs × 3 runs).

The benchmark script plays the tech lead. In the Ratchet set-ups it saves each decision itself, with
\`memory_add\` under the told agent's id, and approves it; in the rules-file set-up it writes the
decision into that agent's file. So the benchmark measures whether the other agent *follows* a saved
decision, not whether an agent saves one (the traced session above shows that part once).
In the rules-file set-up nothing carries a decision to the other agent, so its figure is what happens
when decisions do not travel at all. One rules file read by both tools was measured later, on new tasks: see below.

- **A rules file per tool:** the other agent broke the decision **${silo.crossAgentDecisionViolations} times of ${rep.chances}**.
- **Ratchet 0.1** (agents search Meko with their own queries): **${v01.crossAgentDecisionViolations} of ${rep.chances}**. Not better. This was the
  test written down before the run, and its answer was no.
- **Ratchet 0.2** (plus a team decision log in Meko that every agent fetches first): **${v02.crossAgentDecisionViolations} of ${rep.chances}**,
  with rework rounds down from ${silo.reworkRounds} to ${v02.reworkRounds}. It costs more: ${Math.round((v02.inputTokens / silo.inputTokens - 1) * 100)}% more Claude Code input tokens
  and ${Math.round((v02.credits / silo.credits - 1) * 100)}% more Kiro credits than the rules-file set-up. This is an **exploratory** result:
  0.2 was designed after seeing 0.1 fail, on the same tasks.

${renderReportMd(rep)}

What went wrong in 0.1, and why the log fixes it: the agents did call Meko (Claude Code made
${v01.agentContextSearches} searches; Kiro made ${v01.agentMekoCalls - claudeCalls} calls that its event stream does not name), but the
searches we can read were generic ("coding standards for routes..."). Meko returns the few chunks above its relevance
cutoff, and for such queries those were always standards, never a decision added later. A decision
came back only when the query named it, and an agent starting a new task can't know what to name.
Ratchet 0.2 rebuilds one \`team-decision-log.md\` in the datapack from Meko's promoted memories on
every approval, and every agent's pointer asks for it with one fixed query first. Details:
\`notes/bench-v2-results.md\` (with one correction in \`notes/corrections.md\`).

Meko's own dashboard figures for the benchmark datapacks (\`datapack_metrics\`, six runs) put "context
saved" at ${saved} and "relevant" results at ${relevant}. Read them with care: the agents' actual
input tokens went **up** in both Ratchet set-ups. What costs no model tokens is the review itself.
`;

const readme = readFileSync(join(root, 'README.md'), 'utf8');
writeFileSync(join(root, 'README.md'), readme.replace(/<!-- RESULTS:START -->[\s\S]*<!-- RESULTS:END -->/, `<!-- RESULTS:START -->\n${block}<!-- RESULTS:END -->`));
console.log(block);
