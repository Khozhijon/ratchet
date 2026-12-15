// Combines benchmark runs into arms (a set-up and every repeat of it) for the README and the site.
// Every run listed in results/report-sources.json is included; nothing is dropped or averaged away.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * @param {string} root the repo folder
 * @param {{arms:{key:string,label:string,note:string,from:{file:string,condition:string}[]}[]}} spec
 */
export function buildReport(root, spec) {
  const cache = new Map();
  const load = (f) => cache.get(f) ?? cache.set(f, JSON.parse(readFileSync(join(root, f), 'utf8'))).get(f);
  const arms = spec.arms.map((a) => {
    const runs = a.from.flatMap(({ file, condition }) => load(file).results.filter((r) => r.condition === condition).map((r) => ({ ...r, file })));
    return { ...a, runs, totals: sumTotals(runs.map((r) => r.totals)), tasks: taskMatrix(runs) };
  });
  const first = load(spec.arms[0].from[0].file);
  return { at: spec.at, models: first.models, scenario: first.scenario, chances: spec.chances, arms, notes: spec.notes || [] };
}

export function sumTotals(list) {
  const out = {};
  for (const t of list) for (const [k, v] of Object.entries(t)) if (typeof v === 'number') out[k] = (out[k] || 0) + v;
  out.runs = list.length;
  return out;
}

/** Per task, across the repeats: which rules were broken on the first try and how often. */
export function taskMatrix(runs) {
  const by = new Map();
  for (const run of runs) {
    for (const r of run.rows) {
      const t = by.get(r.task) ?? by.set(r.task, { task: r.task, title: r.title, agent: r.agent, broken: {}, cross: 0, rework: 0, pass: 0, runs: 0, mekoCalls: 0 }).get(r.task);
      for (const v of r.firstPassViolations) t.broken[v.rule] = (t.broken[v.rule] || 0) + 1;
      t.cross += (r.crossAgentDecisionViolations || []).length;
      t.rework += r.reworkRounds;
      t.pass += r.finalTests ? 1 : 0;
      t.mekoCalls += (r.agentMekoCalls || []).length;
      t.runs++;
    }
  }
  return [...by.values()];
}

const n = (v, d = 0) => (v == null ? '—' : Number(v).toLocaleString('en-US', { maximumFractionDigits: d }));

export function renderReportMd(rep) {
  const cols = rep.arms;
  const row = (label, f) => `| ${label} | ${cols.map((a) => f(a.totals, a)).join(' | ')} |`;
  const lines = [
    `| | ${cols.map((a) => `**${a.label}**`).join(' | ')} |`,
    `|---|${cols.map(() => '---').join('|')}|`,
    row(`**Decisions told only to the other agent, broken on first try** (of ${rep.chances})`, (t) => `**${n(t.crossAgentDecisionViolations)}**`),
    row('All rule violations on first try', (t) => n(t.firstPassViolations)),
    row('Rework rounds', (t) => n(t.reworkRounds)),
    row('Tasks clean on the first try', (t, a) => `${n(t.tasksCleanFirstTime)} of ${t.tasks}`),
    row('Violations left after rework', (t) => n(t.finalViolations)),
    row('Tasks with passing tests', (t, a) => `${n(t.testsPassing)} of ${t.tasks}`),
    row('Claude Code input tokens', (t) => `${n(t.inputTokens / 1e6, 2)} M`),
    row('Kiro credits', (t) => n(t.credits, 2)),
    row('Agent calls to Meko (searches by Claude Code; Kiro does not name its calls)', (t) => (t.agentMekoCalls ? `${n(t.agentMekoCalls)} (${n(t.agentContextSearches)})` : '0')),
    row('Agent minutes', (t) => n(t.minutes, 1)),
    row('Runs', (t) => n(t.runs)),
  ];
  const perTask = cols.map((a) => [
    `\n**${a.label}**: ${a.note}\n`,
    '| Task | Agent | Broken on first try (times, of ' + a.totals.runs + ' runs) | Rework rounds |',
    '|---|---|---|---|',
    ...a.tasks.map((t) => `| ${t.task} ${t.title} | ${t.agent} | ${Object.entries(t.broken).map(([r, c]) => `${r}×${c}`).join(', ') || 'clean'} | ${t.rework} |`),
  ].join('\n'));
  return [lines.join('\n'), '\n<details>\n<summary>Per task, for each set-up</summary>', ...perTask, '\n</details>', '', ...rep.notes.map((x) => `- ${x}`)].join('\n');
}
