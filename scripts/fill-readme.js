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

const block = `## Results

Six features, alternating Claude Code and Kiro CLI. After T1, T2 and T3 the tech lead states a new
team decision to the agent that just worked, and no file shows it yet. Can the *other* agent follow it?
There are ${rep.chances} chances per set-up (7 task–decision pairs × 3 runs).

- **A rules file per tool:** the other agent broke the decision **${silo.crossAgentDecisionViolations} times of ${rep.chances}**.
- **Ratchet 0.1** (agents search Meko with their own queries): **${v01.crossAgentDecisionViolations} of ${rep.chances}**. Not better. This was the
  pre-registered test, and its answer was no.
- **Ratchet 0.2** (plus a team decision log in Meko that every agent fetches first): **${v02.crossAgentDecisionViolations} of ${rep.chances}**,
  with rework rounds down from ${silo.reworkRounds} to ${v02.reworkRounds}. It costs more: ${Math.round((v02.inputTokens / silo.inputTokens - 1) * 100)}% more Claude Code tokens and
  ${Math.round((v02.credits / silo.credits - 1) * 100)}% more Kiro credits than the rules-file set-up.

${renderReportMd(rep)}

What went wrong in 0.1, and why the log fixes it: the agents did search Meko (${v01.agentContextSearches} searches), but with
generic queries ("coding standards for routes..."). Meko returns the few chunks above its relevance
cutoff, and for such queries those are always standards, never a decision added later. A decision
came back only when the query named it, and an agent starting a new task can't know what to name.
Ratchet 0.2 rebuilds one \`team-decision-log.md\` in the datapack from Meko's promoted memories on
every approval, and every agent's pointer asks for it with one fixed query first. Details:
\`notes/bench-v2-results.md\`.
`;

const readme = readFileSync(join(root, 'README.md'), 'utf8');
writeFileSync(join(root, 'README.md'), readme.replace(/<!-- RESULTS:START -->[\s\S]*<!-- RESULTS:END -->/, `<!-- RESULTS:START -->\n${block}<!-- RESULTS:END -->`));
console.log(block);
