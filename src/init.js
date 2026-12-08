// Codify a project: one Meko datapack for its standards, ADRs and decisions, and a few-line
// pointer for each coding agent instead of a copied rulebook per tool.
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { rulesInText } from './rules.js';

export const RULE_INDEX = 'ratchet-rules.json';

export const CONFIG_FILE = '.ratchet.json';

/** Knowledge-base documents of the datapack with this file name (empty if they cannot be listed). */
export async function documentsNamed(meko, name) {
  try {
    const docs = await meko.rest(`/datapacks/${meko.datapackId}/knowledge-bases/documents?q=${encodeURIComponent(name)}&page_size=200`);
    const items = docs.data?.documents || docs.data?.items || docs.documents || [];
    return items.filter((d) => (d.filename || d.name || d.document_name) === name);
  } catch {
    return [];
  }
}

export async function removeDocuments(meko, docs, log = () => {}) {
  for (const d of docs) {
    try {
      await meko.rest(`/datapacks/${meko.datapackId}/knowledge-bases/documents/${encodeURIComponent(d.document_id || d.id)}`, { method: 'DELETE' });
    } catch (e) {
      log(`could not remove an old copy: ${e.message}`);
    }
  }
}

export function loadConfig(cwd) {
  const file = join(cwd, CONFIG_FILE);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

/** Create (or find) the datapack and upload every Markdown file in the standards folder. */
export async function codify(meko, { cwd, project, standardsDir = 'standards', log = () => {} }) {
  const dir = resolve(cwd, standardsDir);
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /\.(md|txt)$/.test(f)).sort() : [];
  // Without standards this would replace the project's rule index with an empty one.
  if (!files.length) throw new Error(`no standards in ${standardsDir}/ (*.md). To join a project that already has a datapack, copy its .ratchet.json here and run \`ratchet join\`.`);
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
  const uploaded = [];
  for (const f of files) {
    const older = await documentsNamed(meko, f);
    const r = await meko.uploadDocument(conv, join(dir, f));
    // A changed standard replaces its old copy, so a search never returns both.
    if (!r.already_uploaded) await removeDocuments(meko, older, log);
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
  const retired = loadConfig(cwd)?.retired;
  const config = { project, datapack_id: datapackId, datapack_name: name, rules_artifact: index.content_hash, ...(retired && { retired }) };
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
   standards were written, and the rules earlier reviews found broken. They are short; follow all of them, in every task, even when the task
   does not mention them. If a decision contradicts a standard, tell the person: the review keeps
   checking the standard until a person retires it with \`ratchet retire\`.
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

const START = '<!-- ratchet:start -->';
const END = '<!-- ratchet:end -->';

/**
 * Writes the pointer between two markers. Text a team already has in the file is never replaced:
 * the pointer is added under it (`onKept` names such a file), and a later run changes only the block.
 */
export function writeStubs(cwd, config, agents = ['claude', 'kiro', 'codex'], onKept = () => {}) {
  const written = [];
  for (const a of agents) {
    const rel = STUB_FILES[a];
    if (!rel || written.includes(rel)) continue;
    const abs = join(cwd, rel);
    mkdirSync(dirname(abs), { recursive: true });
    const block = `${START}\n${agentStub(config, a === 'claude' ? 'claude_code' : a)}${END}\n`;
    const old = existsSync(abs) ? readFileSync(abs, 'utf8') : '';
    const from = old.indexOf(START);
    const to = old.indexOf(END, from);
    let body;
    if (from >= 0 && to > from) body = old.slice(0, from) + block + old.slice(to + END.length).replace(/^\n/, '');
    else if (old.trim()) {
      body = `${old.replace(/\n*$/, '\n\n')}${block}`;
      onKept(rel);
    } else body = a === 'kiro' ? `---\ninclusion: always\n---\n\n${block}` : block;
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
  const perFile = Object.fromEntries(files.map((f) => [f, rulesWritten(readFileSync(join(cwd, f), 'utf8'))]));
  const ids = [...new Set(Object.values(perFile).flatMap((m) => Object.keys(m)))].sort(byRuleId);
  const rows = ids.map((id) => {
    const present = files.map((f) => perFile[f][id]).filter(Boolean);
    // Two copies that carry a check disagree when the checks differ; otherwise when the wording does.
    const checked = present.every((r) => r.check);
    const conflicting = new Set(present.map((r) => (checked ? r.check : r.text))).size > 1;
    return { id, title: present[0]?.title || '', in: files.filter((f) => perFile[f][id]), missing: files.filter((f) => !perFile[f][id]), conflicting };
  });
  return { files, rows, drifted: rows.filter((r) => r.missing.length || r.conflicting).length };
}

/**
 * The numbered rules written in a rules file: a heading such as `### R6 Timestamps` with its text,
 * or a bare `ratchet-check` line. `check` and `text` are what two copies of a rule are compared by.
 */
function rulesWritten(content) {
  const out = {};
  for (const r of rulesInText(content)) {
    const check = JSON.stringify({ ...r, title: undefined, source: undefined });
    out[r.id] = { title: r.title || '', text: check, check };
  }
  for (const section of content.split(/^(?=#{1,6} )/m)) {
    const m = /^#{1,6} +([A-Z]{1,3}\d+)\b[:. ]*(.*)$/m.exec(section.split('\n')[0]);
    if (m) out[m[1]] = { title: out[m[1]]?.title || m[2].trim(), text: section.replace(/\s+/g, ' ').trim(), check: out[m[1]]?.check };
  }
  return out;
}

const byRuleId = (a, b) => a.localeCompare(b, 'en', { numeric: true });
export const fileLabel = (f) => basename(f);
