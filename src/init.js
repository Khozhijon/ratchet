// Codify a project: one Meko datapack for its standards, ADRs and decisions, and a few-line
// pointer for each coding agent instead of a copied rulebook per tool.
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { rulesInText } from './rules.js';

export const RULE_INDEX = 'ratchet-rules.json';

export const CONFIG_FILE = '.ratchet.json';

export function loadConfig(cwd) {
  const file = join(cwd, CONFIG_FILE);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

/** Create (or find) the datapack and upload every Markdown file in the standards folder. */
export async function codify(meko, { cwd, project, standardsDir = 'standards', log = () => {} }) {
  const name = `ratchet/${project}`;
  let datapackId;
  // Datapack tools want a conversation too; a setup one in the default datapack serves.
  const prev = meko.datapackId;
  meko.datapackId = '';
  const setup = await meko.conversation(`ratchet setup ${project}`, { kind: 'setup' });
  const found = await meko.call('datapack_list', { query: name, limit: 50, conversation_id: setup });
  const hit = (Array.isArray(found) ? found : []).find((d) => d.datapack_name === name);
  if (hit) datapackId = hit.datapack_id;
  else {
    const made = await meko.call('datapack_create', {
      conversation_id: setup,
      name,
      description: `Standards, architecture decisions and learned decisions for ${project}, shared by every coding agent (Ratchet).`,
    });
    datapackId = made.datapack_id;
  }
  meko.datapackId = datapackId || prev;
  log(`datapack ${name} = ${datapackId}`);

  const conv = await meko.conversation(`codify ${project}`, { kind: 'codify' });
  const dir = resolve(cwd, standardsDir);
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /\.(md|txt)$/.test(f)).sort() : [];
  const uploaded = [];
  for (const f of files) {
    const r = await meko.uploadDocument(conv, join(dir, f));
    uploaded.push({ file: f, key: r.key || r.document_key, already: !!r.already_uploaded, status: r.status });
    log(`uploaded ${f}${r.already_uploaded ? ' (already there)' : ''}`);
  }
  for (const u of uploaded) if (u.key) await waitIndexed(meko, conv, u.key, log);
  const rules = files.flatMap((f) => rulesInText(readFileSync(join(dir, f), 'utf8'), { kind: 'knowledge', id: f }));
  // Search is ranked and can leave a rule out, which a merge gate must not do. So the checkable
  // lines are also kept, complete, as one content-addressed artifact that review reads back.
  const index = await meko.putArtifact(conv, RULE_INDEX, JSON.stringify(rules, null, 1) + '\n', 'application/json');
  await meko.addTurn(conv, {
    input: `Codify ${project}: upload ${files.length} standards files.`,
    output: `Datapack ${name} holds ${files.length} files with ${rules.length} checkable rules.`,
    reasoning: 'One datapack replaces a rules file per tool, so every agent reads the same, current standards.',
    plan: ['Create or find the datapack.', 'Upload each standards file to its knowledge base.', 'Wait until each is indexed.'],
    metadata: { kind: 'codify', files: files, rules: rules.map((r) => r.id) },
  });
  const config = { project, datapack_id: datapackId, datapack_name: name, rules_artifact: index.content_hash };
  writeFileSync(join(cwd, CONFIG_FILE), JSON.stringify(config, null, 2) + '\n');
  return { ...config, files, rules };
}

export async function waitIndexed(meko, conv, key, log, tries = 60) {
  for (let i = 0; i < tries; i++) {
    const s = await meko.call('knowledgebase_document_status', { conversation_id: conv, document_key: key });
    const st = String(s.status || s.state || '').toLowerCase();
    if (['completed', 'complete', 'indexed', 'done', 'ready'].includes(st)) return s;
    if (['failed', 'error'].includes(st)) throw new Error(`indexing ${key} failed: ${s.error || ''}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
  log(`still indexing ${key}; continuing`);
}

/** The pointer every agent reads instead of a rulebook. */
export function agentStub({ datapack_id, datapack_name, project }, agent) {
  return `# ${project}: team context lives in Meko

This project's coding standards, architecture decisions (ADRs) and the decisions the team has made
since are in the Meko datapack \`${datapack_name}\` (datapack_id \`${datapack_id}\`). They are not
copied into this file, so they never drift.

Before you write or change code:
1. Call the meko MCP tool \`context_search\` with that datapack_id, the query \`team decision log\`
   and limit 20. It returns \`team-decision-log.md\`: every decision the team made after the
   standards were written. They are short; follow all of them, in every task, even when the task
   does not mention them. A decision overrides older standards text it contradicts.
2. Call \`context_search\` again with a query that names the task and the files you will touch, for
   the standards that apply. Do it again when you move to a different area.
3. Follow every rule it returns. Lines starting \`ratchet-check:\` are how the review agent checks
   the rule; read them as part of the rule.

When a person tells you a new team decision (a convention, a library to use or avoid), save it with
\`memory_add\` in that datapack, text starting with its id, for example
\`D7: <decision>. <why>\`. If a program could check it, add a second line to the same memory:
\`ratchet-check: {"id":"D7","title":"<short>","files":"src/routes/*.js","require":"<regex every such file must contain>"}\`
(use \`forbid\` instead of \`require\` for something that must not appear; \`when\` is an optional regex that
limits the rule to files containing it). A person approves it later; until then it is a proposal.

When you finish, record your turn with \`conversation_add_message\`: what you were asked, what you
did, your reasoning, your plan, and in metadata the rule and decision ids you followed. Agent id:
\`${agent}:${project}\`.

Changes are checked by \`ratchet review\` against the same datapack before they merge.
`;
}

export const STUB_FILES = {
  claude: 'CLAUDE.md',
  codex: 'AGENTS.md',
  opencode: 'AGENTS.md',
  kiro: '.kiro/steering/team-context.md',
  cursor: '.cursor/rules/team-context.mdc',
};

export function writeStubs(cwd, config, agents = ['claude', 'kiro', 'codex']) {
  const written = [];
  for (const a of agents) {
    const rel = STUB_FILES[a];
    if (!rel || written.includes(rel)) continue;
    const abs = join(cwd, rel);
    mkdirSync(dirname(abs), { recursive: true });
    const body = a === 'kiro' ? `---\ninclusion: always\n---\n\n${agentStub(config, a)}` : agentStub(config, a === 'claude' ? 'claude_code' : a);
    writeFileSync(abs, body);
    written.push(rel);
  }
  return written;
}

/** The "before" picture: the same rules copied into each tool's file, and how they differ. */
export function drift(cwd) {
  const candidates = ['CLAUDE.md', 'AGENTS.md', '.cursorrules', '.github/copilot-instructions.md'];
  const steering = join(cwd, '.kiro/steering');
  if (existsSync(steering)) for (const f of readdirSync(steering)) candidates.push(`.kiro/steering/${f}`);
  const files = candidates.filter((f) => existsSync(join(cwd, f)));
  const perFile = Object.fromEntries(
    files.map((f) => [f, Object.fromEntries(rulesInText(readFileSync(join(cwd, f), 'utf8')).map((r) => [r.id, r]))]),
  );
  const ids = [...new Set(Object.values(perFile).flatMap((m) => Object.keys(m)))].sort(byRuleId);
  const rows = ids.map((id) => {
    const specs = files.map((f) => perFile[f][id]);
    const present = specs.filter(Boolean);
    const differ = new Set(present.map((s) => JSON.stringify({ ...s, source: undefined }))).size > 1;
    return { id, title: present[0]?.title || '', in: files.filter((f) => perFile[f][id]), missing: files.filter((f) => !perFile[f][id]), conflicting: differ };
  });
  return { files, rows, drifted: rows.filter((r) => r.missing.length || r.conflicting).length };
}

const byRuleId = (a, b) => a.localeCompare(b, 'en', { numeric: true });
export const fileLabel = (f) => basename(f);
