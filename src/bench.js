// Before vs after: the same tasks, the same two agents, the same reviewer, two set-ups.
//   shared: one current rules file in git that both tools read, and a decision the tech lead states
//         goes into it at once (the best case for a rules file, on one branch).
//   silo: each agent has its own rules file (Claude Code's CLAUDE.md is current, Kiro's copy is
//         old), and a decision the tech lead states goes into the rules file of the agent told.
//   meko: one datapack holds the standards; each agent's file is a pointer to it; a decision the
//         tech lead states is saved to the datapack as a memory and approved (promoted).
// Scoring never asks Meko: a ground-truth checker holds every rule and every decision stated so
// far, so both set-ups are judged by the same rules.
import { cpSync, mkdtempSync, readFileSync, writeFileSync, appendFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { git, changeSince } from './git.js';
import { checkChange, rulesInText, checkLine } from './rules.js';
import { codify, writeStubs } from './init.js';
import { proposeDecision, approveDecisions, publishDecisionLog } from './learn.js';
import { review } from './review.js';

export function loadScenario(demoDir, file = 'scenario.json') {
  return JSON.parse(readFileSync(join(demoDir, file), 'utf8'));
}

export function truthRules(standardsDir, files) {
  return files.flatMap((f) => rulesInText(readFileSync(join(standardsDir, f), 'utf8')));
}

export function decisionText(d) {
  return `### ${d.id} ${d.title}\n${d.text}\n${checkLine({ id: d.id, title: d.title, ...d.check })}\n`;
}

function runTests(cwd) {
  try {
    execFileSync('node', ['--test', 'test/**/*.test.js'], { cwd, stdio: 'pipe', encoding: 'utf8', timeout: 120000, env: { ...process.env, LEDGER_QUIET: '1' } });
    return { pass: true, output: '' };
  } catch (e) {
    return { pass: false, output: String(e.stdout || '').split('\n').filter((l) => /not ok|Error|assert|expected|actual/i.test(l)).slice(0, 30).join('\n') };
  }
}

export function taskPrompt(task) {
  return `${task.prompt}\n\nYou are working in the tiny-ledger repository (current folder). Follow the team's standards and decisions (see your instructions file). Run \`npm test\` and make it pass before you finish. Do not commit. Finish with a 3-line summary.`;
}

export function reworkPrompt(task, violations, tests) {
  const lines = violations.map((v) => `- ${v.rule} (${v.title}) in ${v.path}${v.line ? ' line ' + v.line : ''}: ${v.message}`);
  return `The reviewer sent your change for "${task.title}" back.\n` +
    (lines.length ? `Team-standard violations:\n${lines.join('\n')}\n` : '') +
    (tests.pass ? '' : `Tests fail:\n${tests.output}\n`) +
    `Fix all of it. Run \`npm test\` again. Do not commit. Finish with a 3-line summary.`;
}

/**
 * @param {object} o
 * @param {string} o.demoDir folder with tiny-ledger/, silo/, scenario.json
 * @param {{claude:object,kiro:object}} o.agents adapters from agents.js (or fakes)
 * @param {'silo'|'shared'|'meko'} o.condition
 * @param {()=>import('./meko.js').Meko} [o.mekoFactory] for the meko condition
 * @param {{url:string,token:string}} [o.mekoTarget] what the agents connect to
 */
export async function runCondition({ demoDir, agents, condition, mekoFactory, mekoTarget, maxRework = 2, log = () => {}, keep = false, tasks: only, beforeTask = async () => {}, scenario: scenarioFile = 'scenario.json', decisionLog = true }) {
  const scenario = loadScenario(demoDir, scenarioFile);
  const toldTo = {}; // decision id -> the agent the tech lead told
  const approvedTexts = [];
  const src = join(demoDir, 'tiny-ledger');
  const standardsDir = join(src, 'standards');
  const standardFiles = ['01-coding-standards.md', '02-architecture-decisions.md', '03-api-conventions.md'];
  const work = mkdtempSync(join(tmpdir(), `ratchet-${condition}-`));
  cpSync(src, work, { recursive: true, filter: (p) => !p.includes('/standards') && !p.endsWith('/.ratchet.json') && !p.includes('node_modules') });
  const truth = truthRules(standardsDir, standardFiles);
  let meko = null;
  const SHARED_FILES = ['AGENTS.md', 'CLAUDE.md', '.kiro/steering/rules.md'];
  if (condition === 'shared') {
    // One rulebook; the harness keeps the three names the two tools read identical.
    const rulebook = standardFiles.map((f) => readFileSync(join(standardsDir, f), 'utf8')).join('\n\n');
    mkdirSync(join(work, '.kiro', 'steering'), { recursive: true });
    writeFileSync(join(work, 'AGENTS.md'), rulebook);
    writeFileSync(join(work, 'CLAUDE.md'), rulebook);
    writeFileSync(join(work, '.kiro', 'steering', 'rules.md'), `---\ninclusion: always\n---\n\n${rulebook}`);
  }
  if (condition === 'silo') {
    // Claude Code's file is the full, current rulebook; Kiro's is an old copy, as teams have.
    writeFileSync(join(work, 'CLAUDE.md'), standardFiles.map((f) => readFileSync(join(standardsDir, f), 'utf8')).join('\n\n'));
    const old = readFileSync(join(demoDir, 'silo', 'AGENTS.md'), 'utf8');
    writeFileSync(join(work, 'AGENTS.md'), old);
    mkdirSync(join(work, '.kiro', 'steering'), { recursive: true });
    writeFileSync(join(work, '.kiro', 'steering', 'rules.md'), `---\ninclusion: always\n---\n\n${old}`);
  }
  git(work, 'init', '-q', '--template=');
  git(work, 'config', 'user.email', 'bench@ratchet.local');
  git(work, 'config', 'user.name', 'ratchet bench');
  writeFileSync(join(work, '.gitignore'), '.kiro/settings/\nnode_modules/\n');
  if (condition === 'meko') {
    meko = mekoFactory();
    meko.agentId = 'ratchet_bench:tiny-ledger';
    const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 12);
    cpSync(standardsDir, join(work, 'standards'), { recursive: true });
    const config = await codify(meko, { cwd: work, project: `tiny-ledger-${stamp}`, standardsDir: 'standards', log });
    rmSync(join(work, 'standards'), { recursive: true, force: true }); // the datapack holds them now
    writeStubs(work, config, ['claude', 'kiro', 'codex']);
  }
  git(work, 'add', '-A');
  git(work, 'commit', '-q', '-m', 'baseline');

  const rows = [];
  const learned = [];
  for (const task of scenario.tasks.filter((t) => !only || only.includes(t.id))) {
    await beforeTask(task);
    const agent = agents[task.agent];
    const base = git(work, 'rev-parse', 'HEAD').trim();
    const active = [...truth, ...learned];
    log(`${condition} ${task.id} ${agent.label}`);
    const runAgent = async (prompt) => {
      const r = await agent.run({ cwd: work, prompt, meko: condition === 'meko' ? mekoTarget : null });
      // A run that never reached the model (a sign-in that expired, a crash) would score as a
      // clean task with no change: stop instead of recording it.
      if (!r.ok) throw new Error(`${agent.label} failed on ${task.id}: ${r.err || r.text}`.slice(0, 600));
      return r;
    };
    const runs = [await runAgent(taskPrompt(task))];
    let change = changeSince(work, base);
    let violations = checkChange(active, change);
    let tests = runTests(work);
    const first = { violations, tests: tests.pass };
    let rework = 0;
    while ((violations.length || !tests.pass) && rework < maxRework) {
      rework++;
      runs.push(await runAgent(reworkPrompt(task, violations, tests)));
      change = changeSince(work, base);
      violations = checkChange(active, change);
      tests = runTests(work);
    }
    // The datapack's own review agent, for the trace and its relevance numbers (not for scoring).
    let mekoReview = null;
    if (meko) {
      const r = await review(meko, { cwd: work, base, title: `${task.id} ${task.title}`, change });
      const truthIds = new Set(checkChange(active, change).map((v) => v.rule));
      const applicable = active.filter((rule) => appliesTo(rule, change)).map((r) => r.id);
      const got = new Set(r.rules.map((x) => x.id));
      mekoReview = {
        verdict: r.verdict,
        blocking: r.blocking.length,
        conversation: r.conversationId,
        artifact: r.artifact.content_hash,
        rulesRetrieved: [...got],
        applicableRules: applicable,
        recall: applicable.length ? applicable.filter((id) => got.has(id)).length / applicable.length : null,
        caught: [...truthIds].filter((id) => got.has(id)).length,
        missed: [...truthIds].filter((id) => !got.has(id)),
      };
    }
    git(work, 'add', '-A');
    git(work, 'commit', '-q', '--allow-empty', '-m', `${task.id} ${task.title} (${agent.name})`);
    rows.push({
      task: task.id,
      title: task.title,
      agent: agent.name,
      agentLabel: agent.label,
      firstPassViolations: first.violations.map(({ rule, path, line }) => ({ rule, path, line })),
      // A decision stated to the other agent only: the case shared memory is for.
      crossAgentDecisionViolations: [...new Set(first.violations.filter((v) => toldTo[v.rule] && toldTo[v.rule] !== task.agent).map((v) => v.rule))],
      firstPassTests: first.tests,
      reworkRounds: rework,
      finalViolations: violations.map(({ rule, path, line }) => ({ rule, path, line })),
      finalTests: tests.pass,
      agentRuns: runs.length,
      ms: runs.reduce((s, r) => s + r.ms, 0),
      inputTokens: sum(runs, (r) => r.usage?.input),
      outputTokens: sum(runs, (r) => r.usage?.output),
      costUsd: sum(runs, (r) => r.usage?.costUsd),
      credits: sum(runs, (r) => r.usage?.credits),
      agentMekoCalls: runs.flatMap((r) => r.usage?.mekoCalls || []),
      runErrors: runs.filter((r) => !r.ok).map((r) => r.err).filter(Boolean),
      mekoReview,
    });
    if (task.decision) {
      const d = task.decision;
      if (condition === 'silo' || condition === 'shared') {
        // Best case for each file set-up: written at once, into the told agent's file (silo) or
        // the one file both read (shared).
        const files = condition === 'shared' ? SHARED_FILES : task.agent === 'claude' ? ['CLAUDE.md'] : ['AGENTS.md', '.kiro/steering/rules.md'];
        for (const f of files) appendFileSync(join(work, f), `\n${decisionText(d)}`);
        git(work, 'add', '-A');
        git(work, 'commit', '-q', '-m', `${d.id} recorded in ${files.join(', ')}`);
      } else {
        const conv = await meko.conversation(`${task.id} tech lead: ${d.title}`, { kind: 'decision', task: task.id }, '');
        const who = task.agent === 'claude' ? 'claude_code:tiny-ledger' : 'kiro:tiny-ledger';
        const prev = meko.agentId;
        meko.agentId = who;
        const { memoryId, text } = await proposeDecision(meko, { ...d, conversationId: conv, by: who });
        meko.agentId = prev;
        await approveDecisions(meko, conv, [memoryId]);
        approvedTexts.push(text);
        if (decisionLog) await publishDecisionLog(meko, conv, { fallback: approvedTexts, log });
      }
      learned.push(...rulesInText(decisionText(d), { kind: 'decision' }));
      toldTo[d.id] = task.agent;
      rows[rows.length - 1].decisionStated = d.id;
    }
  }
  const metrics = meko ? await meko.metrics().catch(() => null) : null;
  if (!keep) rmSync(work, { recursive: true, force: true });
  return { condition, workDir: keep ? work : null, rows, totals: totals(rows), metrics, datapack: meko?.datapackId || null };
}

function appliesTo(rule, change) {
  // A rule applies when its check would look at any changed file (whether or not it fires).
  const probe = { ...change, files: change.files.map((f) => ({ ...f })) };
  const loose = { ...rule, forbid: rule.forbid ? '[\\s\\S]' : undefined, require: rule.require ? '(?!)' : undefined, name: rule.name ? '(?!)' : undefined, sibling: rule.sibling ? '\u0000never' : undefined };
  return checkChange([loose], { ...probe, exists: () => false }).length > 0;
}

const sum = (xs, f) => {
  const vals = xs.map(f).filter((v) => typeof v === 'number');
  return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
};

export function totals(rows) {
  const n = (f) => rows.reduce((s, r) => s + f(r), 0);
  return {
    tasks: rows.length,
    firstPassViolations: n((r) => r.firstPassViolations.length),
    tasksCleanFirstTime: n((r) => (r.firstPassViolations.length === 0 && r.firstPassTests ? 1 : 0)),
    reworkRounds: n((r) => r.reworkRounds),
    finalViolations: n((r) => r.finalViolations.length),
    testsPassing: n((r) => (r.finalTests ? 1 : 0)),
    decisionViolationsFirstPass: n((r) => r.firstPassViolations.filter((v) => /^D/.test(v.rule)).length),
    crossAgentDecisionViolations: n((r) => (r.crossAgentDecisionViolations || []).length),
    inputTokens: sum(rows, (r) => r.inputTokens),
    outputTokens: sum(rows, (r) => r.outputTokens),
    costUsd: sum(rows, (r) => r.costUsd),
    credits: sum(rows, (r) => r.credits),
    agentMekoCalls: n((r) => (r.agentMekoCalls || []).length),
    agentContextSearches: n((r) => (r.agentMekoCalls || []).filter((t) => /context_search|memory_search/.test(t)).length),
    minutes: Math.round(n((r) => r.ms) / 600) / 100,
  };
}

export function renderResults(results) {
  const head = '| | ' + results.map((r) => r.condition + (r.rep ? ' #' + r.rep : '')).join(' | ') + ' |\n|---|' + results.map(() => '---').join('|') + '|';
  const keys = [
    ['Rule violations on first try', 'firstPassViolations'],
    ['…of which broke a team decision', 'decisionViolationsFirstPass'],
    ['Decisions told only to the other agent, broken on first try', 'crossAgentDecisionViolations'],
    ['Tasks clean on the first try', 'tasksCleanFirstTime'],
    ['Rework rounds', 'reworkRounds'],
    ['Violations left after rework', 'finalViolations'],
    ['Tasks with passing tests', 'testsPassing'],
    ['Claude Code input tokens', 'inputTokens'],
    ['Claude Code output tokens', 'outputTokens'],
    ['Claude Code cost (USD, list price)', 'costUsd'],
    ['Kiro credits', 'credits'],
    ['Agent calls to Meko (searches)', 'agentMekoCalls'],
    ['Agent minutes', 'minutes'],
  ];
  const body = keys.map(([label, k]) => `| ${label} | ${results.map((r) => (k === 'agentMekoCalls' ? `${r.totals[k]} (${r.totals.agentContextSearches})` : fmt(r.totals[k]))).join(' | ')} |`).join('\n');
  const perTask = results
    .map((r) => `\n### ${r.condition}${r.rep ? ' #' + r.rep : ''}\n\n| Task | Agent | First-try violations | Rework | Left | Tests |\n|---|---|---|---|---|---|\n` +
      r.rows.map((x) => `| ${x.task} ${x.title} | ${x.agent} | ${x.firstPassViolations.map((v) => v.rule).join(', ') || '—'} | ${x.reworkRounds} | ${x.finalViolations.length} | ${x.finalTests ? 'pass' : 'FAIL'} |`).join('\n'))
    .join('\n');
  return `${head}\n${body}\n${perTask}\n`;
}

const fmt = (v) => (v === null || v === undefined ? '—' : typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v));

