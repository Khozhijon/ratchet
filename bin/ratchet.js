#!/usr/bin/env node
// ratchet: one memory for every coding agent, kept in Meko.
import { parseArgs } from 'node:util';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Meko, mekoTarget } from '../src/meko.js';
import { codify, writeStubs, drift, loadConfig } from '../src/init.js';
import { review, loadRules, promotedMemories } from '../src/review.js';
import { proposeDecision, approveDecisions, pendingDecisions, publishDecisionLog } from '../src/learn.js';
import { runCondition, renderResults } from '../src/bench.js';
import { changeSince } from '../src/git.js';
import { reach, rulesInText } from '../src/rules.js';
import { claudeAgent, kiroAgent } from '../src/agents.js';

const HELP = `ratchet: teach a standard once; every coding agent follows it.

  ratchet init --project <name> [--standards standards] [--agents claude,kiro,codex]
      Create the project's Meko datapack, upload its standards and ADRs, write a short
      pointer file for each agent (CLAUDE.md, AGENTS.md, .kiro/steering) instead of a rulebook.
  ratchet join [--agents claude,kiro,codex]
      In another repository that has a copy of .ratchet.json: write the agents' pointer files.
  ratchet drift
      Show how the rules copied into each agent's file have drifted apart (the "before").
  ratchet review [--base HEAD] [--title t]
      Check the working change against the datapack. Exit 1 if an approved rule is broken.
  ratchet learn --id D7 --title t --text t [--check '{"files":"src/**","forbid":"..."}'] [--agent a]
      Save a decision made in a session, as a proposal (reviews warn on it).
  ratchet pending | ratchet approve <D7 | memory-id>...
      List proposed decisions and which files each check would look at; a person approves them.
  ratchet retire <rule-id>...
      Stop checking a standard a newer decision replaces. Written to .ratchet.json: commit it.
  ratchet decisions
      Print every approved decision, read directly from Meko (for scripts and hooks).
  ratchet trace <conversation-id>
      Show a conversation's turns: reasoning (which rules, from where), plan, and the Meko calls.
  ratchet report <artifact-hash>
      Fetch a saved review report back from Meko.
  ratchet metrics
      The datapack's context size, token efficiency and relevance, from Meko.
  ratchet bench [--conditions silo,meko] [--scenario scenario.json] [--repeat 3] [--tasks T1,T2] [--out results] [--claude-model haiku] [--kiro-model claude-haiku-4.5]
      Run the before/after benchmark on the tiny-ledger demo.

Meko: MEKO_URL (default http://127.0.0.1:7777), MEKO_TOKEN or MEKO_HOME/client.token.`;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    project: { type: 'string' }, standards: { type: 'string', default: 'standards' }, agents: { type: 'string', default: 'claude,kiro,codex' },
    base: { type: 'string', default: 'HEAD' }, title: { type: 'string' }, id: { type: 'string' }, text: { type: 'string' }, check: { type: 'string' },
    agent: { type: 'string' }, conditions: { type: 'string', default: 'silo,meko' }, tasks: { type: 'string' }, out: { type: 'string', default: 'results' }, scenario: { type: 'string', default: 'scenario.json' }, repeat: { type: 'string', default: '1' },
    'claude-model': { type: 'string', default: 'haiku' }, 'kiro-model': { type: 'string', default: 'claude-haiku-4.5' }, keep: { type: 'boolean' }, 'no-decision-log': { type: 'boolean' },
    json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  },
});
const [cmd, ...rest] = positionals;
const cwd = process.cwd();
const say = (...a) => console.log(...a);

function client() {
  const cfg = loadConfig(cwd);
  return new Meko({ datapackId: cfg?.datapack_id || '', agentId: o.agent || 'ratchet:' + (cfg?.project || 'cli') });
}

/** LOAD_LIMIT=15: before each task, wait while the 5-minute load average is at or over the limit. */
async function waitForCoolMachine() {
  const limit = Number(process.env.LOAD_LIMIT);
  if (!limit) return;
  const { loadavg } = await import('node:os');
  while (loadavg()[1] >= limit) {
    say(`  5-min load ${loadavg()[1].toFixed(1)} >= ${limit}, waiting`);
    await new Promise((r) => setTimeout(r, 120_000));
  }
}

/** `ratchet approve D1`: the one pending memory that carries that id. Two of them need the memory id. */
function idsFor(pending, args) {
  return args.map((a) => {
    if (!/^[A-Z]{1,3}\d+$/.test(a)) return a;
    const hits = pending.filter((m) => m.text.startsWith(`${a}:`));
    if (hits.length !== 1) throw new Error(hits.length ? `${hits.length} proposals use ${a}: approve one by its memory id (\`ratchet pending\`)` : `no pending decision ${a}`);
    say(`${a} is memory ${hits[0].id}:\n  ${hits[0].text.replace(/\n/g, '\n  ')}`);
    return hits[0].id;
  });
}

async function main() {
  if (!cmd || o.help) return say(HELP);
  if (cmd === 'init') {
    if (!o.project) throw new Error('--project is required');
    const meko = client();
    const cfg = await codify(meko, { cwd, project: o.project, standardsDir: o.standards, log: say });
    const kept = [];
    const files = writeStubs(cwd, cfg, o.agents.split(','), (f) => kept.push(f));
    say(`${cfg.files.length} files, ${cfg.rules.length} checkable rules in ${cfg.datapack_name}. Wrote ${files.join(', ')}.`);
    if (kept.length) say(`Kept your own text in ${kept.join(', ')} and added the pointer under it. Remove rules there that Meko now holds.`);
    say('Connect your agents to Meko: meko agent connect claude; meko agent connect kiro');
    return;
  }
  if (cmd === 'join') {
    const cfg = loadConfig(cwd);
    if (!cfg) throw new Error('copy the project\'s .ratchet.json into this repository first');
    const kept = [];
    const files = writeStubs(cwd, cfg, o.agents.split(','), (f) => kept.push(f));
    say(`Joined ${cfg.datapack_name}: wrote ${files.join(', ')}. Commit them with .ratchet.json.`);
    if (kept.length) say(`Kept your own text in ${kept.join(', ')} and added the pointer under it.`);
    return;
  }
  if (cmd === 'drift') {
    const d = drift(cwd);
    if (o.json) return say(JSON.stringify(d, null, 2));
    say(`Rules files: ${d.files.join(', ') || 'none'}`);
    for (const r of d.rows) say(`${r.id.padEnd(4)} ${r.title.padEnd(34)} ${r.missing.length ? 'missing from ' + r.missing.join(', ') : r.conflicting ? 'DIFFERENT RULE in ' + r.in.join(' and ') : 'in all'}`);
    say(`${d.drifted} of ${d.rows.length} rules have drifted.`);
    return;
  }
  if (cmd === 'review') {
    const r = await review(client(), { cwd, base: o.base, title: o.title || 'working change' });
    say(r.report);
    say(`trace: ratchet trace ${r.conversationId}`);
    if (r.learned.length) say(`Added to the team decision log as often broken: ${r.learned.join(', ')}`);
    if (r.lessonError) say(`(the decision log could not be updated: ${r.lessonError})`);
    process.exitCode = r.blocking.length ? 1 : 0;
    return;
  }
  if (cmd === 'learn') {
    const meko = client();
    if (!o.id || !o.title || !o.text) throw new Error('--id, --title and --text are required');
    const conv = await meko.conversation(`decision ${o.id}: ${o.title}`, { kind: 'decision' });
    const r = await proposeDecision(meko, { id: o.id, title: o.title, text: o.text, check: o.check ? JSON.parse(o.check) : undefined, conversationId: conv });
    say(`Proposed ${o.id} as memory ${r.memoryId}. Reviews warn on it now; to put it in the team decision log: ratchet approve ${r.memoryId}`);
    return;
  }
  if (cmd === 'pending') {
    const meko = client();
    const conv = await meko.conversation('pending decisions', { kind: 'pending' });
    // The whole memory, check line included: it is what the person is about to make blocking.
    const taken = new Set((await loadRules(meko, conv, { rulesArtifact: loadConfig(cwd)?.rules_artifact })).reused.map((r) => r.source.id));
    let tree = null;
    try {
      tree = changeSince(cwd, '4b825dc642cb6eb9a060e54bf8d69288fbee4904'); // git's empty tree: every file
    } catch {
      say('(not a git repository: cannot show which files each check looks at)');
    }
    for (const m of await pendingDecisions(meko, conv)) {
      say(`${m.id}  ${m.agent}\n  ${m.text.replace(/\n/g, '\n  ')}`);
      if (taken.has(m.id)) say('  NOTE: this id is already used by another rule. Approving adds a second check; it replaces nothing.');
      for (const rule of tree ? rulesInText(m.text) : []) {
        const x = reach(rule, tree);
        say(`  On this checkout the check looks at ${x.looks.length} of ${x.looks.length + x.skips.length} files it names.`);
        if (x.skips.length) say(`  It does NOT look at: ${x.skips.join(', ')}`);
        if (x.fails.length) say(`  It would fail today on: ${x.fails.join(', ')}`);
      }
    }
    return;
  }
  if (cmd === 'approve') {
    const meko = client();
    if (!rest.length) throw new Error('name what to approve: a decision id such as D1, or a memory id from `ratchet pending`');
    const conv = await meko.conversation('approve decisions', { kind: 'approve' });
    const ids = rest.some((x) => /^[A-Z]{1,3}\d+$/.test(x)) ? idsFor(await pendingDecisions(meko, conv), rest) : rest;
    const r = await approveDecisions(meko, conv, ids);
    say(`Approved (promoted to shared knowledge): ${r.promoted.join(', ') || 'none'}${r.notFound.length ? '; not found: ' + r.notFound.join(', ') : ''}`);
    const cfg = loadConfig(cwd);
    const retired = cfg?.retired || [];
    const rules = await loadRules(meko, conv, { rulesArtifact: cfg?.rules_artifact, retired });
    const logDoc = await publishDecisionLog(meko, conv, { rules, retired, log: say });
    say(`Team decision log rebuilt: ${logDoc.count} decisions.`);
    return;
  }
  if (cmd === 'retire') {
    const cfg = loadConfig(cwd);
    if (!cfg) throw new Error('no .ratchet.json here: run `ratchet init` first');
    if (!rest.length) throw new Error('name at least one rule id, for example: ratchet retire R6');
    cfg.retired = [...new Set([...(cfg.retired || []), ...rest])];
    writeFileSync(join(cwd, '.ratchet.json'), JSON.stringify(cfg, null, 2) + '\n');
    say(`Retired: ${cfg.retired.join(', ')}. Commit .ratchet.json: reviews read it from the base commit, so it counts after that.`);
    try {
      const meko = client();
      const conv = await meko.conversation(`retire ${rest.join(' ')}`, { kind: 'retire' });
      const rules = await loadRules(meko, conv, { rulesArtifact: cfg.rules_artifact, retired: cfg.retired });
      await publishDecisionLog(meko, conv, { rules, retired: cfg.retired });
      say('The team decision log now tells agents not to follow them.');
    } catch (e) {
      say(`(the decision log could not be updated, so agents are not told yet: ${e.message})`);
    }
    return;
  }
  if (cmd === 'decisions') {
    // The same list as the team decision log, read directly: complete, no ranked search.
    const list = (await promotedMemories(client())).filter((m) => /ratchet-check:|^D\d+:/m.test(m.data || ''));
    for (const m of list.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) say(`- ${m.data.replace(/\n/g, '\n  ')}`);
    return;
  }
  if (cmd === 'trace') {
    const meko = client();
    const t = await meko.rest(`/datapacks/${meko.datapackId}/conversations/${rest[0]}`);
    const conv = t.data?.conversation || t;
    say(`${conv.title || ''} (${conv.agent_id || ''})`);
    for (const turn of conv.thread || conv.turns || []) {
      say(`\n> ${String(turn.input).split('\n')[0]}\n< ${String(turn.output).split('\n')[0]}`);
      if (turn.reasoning) say(`  why: ${turn.reasoning}`);
      for (const p of turn.plan || []) say(`  - ${p}`);
      for (const c of turn.calls || []) say(`  meko ${c.tool || c.tool_name || ''} ${c.duration_ms ?? c.ms ?? ''}ms ${c.ok === false || c.success === false ? 'FAILED' : ''}`);
    }
    return;
  }
  if (cmd === 'report') {
    const meko = client();
    const conv = await meko.conversation('read a review report', { kind: 'report' });
    return say((await meko.getArtifact(conv, rest[0])).text);
  }
  if (cmd === 'metrics') return say(JSON.stringify(await client().metrics(), null, 2));
  if (cmd === 'bench') {
    const agents = { claude: claudeAgent({ model: o['claude-model'] }), kiro: kiroAgent({ model: o['kiro-model'] }) };
    const results = [];
    const reps = Math.max(1, Number(o.repeat) || 1);
    mkdirSync(o.out, { recursive: true });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    // Written after every run, so a run lost to a quota or a sign-in does not take the others along.
    const save = () => writeFileSync(join(o.out, `bench-${stamp}.json`), JSON.stringify({ at: new Date().toISOString(), scenario: o.scenario, repeats: reps, models: { claude: o['claude-model'], kiro: o['kiro-model'] }, results }, null, 2));
    // Repeats are interleaved (silo, meko, silo, meko...) so a slow or noisy hour hits both set-ups.
    for (let rep = 1; rep <= reps; rep++) for (const condition of o.conditions.split(',')) {
      if (reps > 1) say(`--- repeat ${rep} of ${reps}: ${condition}`);
      results.push({ ...(await runCondition({
        demoDir: join(root, 'demo'), agents, condition, keep: o.keep, log: say,
        tasks: o.tasks?.split(','),
        mekoFactory: () => new Meko({ agentId: 'ratchet_bench:tiny-ledger' }),
        mekoTarget: mekoTarget(),
        beforeTask: waitForCoolMachine,
        scenario: o.scenario,
        decisionLog: !o['no-decision-log'],
      })), ...(reps > 1 ? { rep } : {}) });
      save();
    }
    const md = renderResults(results);
    writeFileSync(join(o.out, `bench-${stamp}.md`), md);
    say(md);
    return;
  }
  throw new Error(`unknown command ${cmd}\n\n${HELP}`);
}

main().catch((e) => {
  console.error(`ratchet: ${e.message}`);
  process.exitCode = 2;
});
