// The review agent: checks a change against what the team's Meko datapack knows, not against a
// rules file. Every rule it applies is cited by the memory or knowledge chunk it came from, and the
// review itself is saved back to Meko as a conversation turn (the decision trace) and an artifact.
import { changeSince, describeChange } from './git.js';
import { checkChange, rulesInText, dedupeRules } from './rules.js';
import { chunksOf, memoriesOf } from './meko.js';

const MAX_FILE_QUERIES = 12;

/**
 * What to ask Meko about a change. A bag of every word in a file buries the one rule that matters,
 * so the queries are narrow: one for each folder touched, and one per few "salient" names a file
 * adds (functions it calls, modules it imports, globals it touches), plus one team-wide query.
 */
export function reviewQueries(change) {
  const queries = ['team-wide coding standards, rules and approved decisions for this project'];
  const dirs = [...new Set(change.files.map((f) => f.path.split('/').slice(0, -1).join('/') || '.'))];
  for (const d of dirs.slice(0, 6)) queries.push(`rules for files in ${d}/: naming, structure, tests, exports`);
  const salient = new Map();
  for (const f of change.files.slice(0, MAX_FILE_QUERIES)) {
    for (const a of f.added) {
      for (const m of a.text.matchAll(/(?:\b(?:import|from)\s+['"{]?\s*([\w@/.:-]+)|([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*\(|\bnew\s+([A-Z]\w*)|\b(Math|Date|JSON|process|console|crypto|res|req)\.\w+)/g)) {
        const name = (m[1] || m[2] || m[3] || m[0]).replace(/^\.+/, '');
        if (!name || COMMON.has(name) || name.length < 3) continue;
        salient.set(name, (salient.get(name) || 0) + 1);
      }
    }
  }
  const names = [...salient.keys()].slice(0, 20);
  for (let i = 0; i < names.length; i += 2) queries.push(`team rule or decision about ${names.slice(i, i + 2).join(' and ')}`);
  return queries;
}

const COMMON = new Set(['if', 'for', 'while', 'return', 'switch', 'catch', 'function', 'async', 'await', 'test', 'assert', 'equal', 'deepEqual', 'ok', 'map', 'filter', 'push', 'find', 'some', 'every', 'reduce', 'forEach', 'join', 'slice', 'includes', 'keys', 'values', 'entries', 'then', 'node:test', 'node:assert/strict', 'assert.equal', 'assert.deepEqual', 'assert.ok']);

/** Ask Meko which standards apply to this change. */
export async function retrieveRules(meko, conversationId, change) {
  const queries = reviewQueries(change);
  const found = [];
  const tokens = { sent: 0, baseline: 0, searches: 0 };
  for (const q of queries) {
    const reply = await meko.search(conversationId, q, { limit: 5 });
    tokens.searches++;
    const sent = tokensSent(reply.token_savings);
    tokens.sent += sent;
    tokens.baseline += sent + (Number(reply.token_savings?.tokens_saved) || 0);
    for (const c of chunksOf(reply)) {
      const promoted = c.metadata_filters?.source === 'memory';
      for (const r of rulesInText(c.chunk_text, { kind: promoted ? 'promoted_memory' : 'knowledge', id: c.id, memory_id: c.metadata_filters?.memory_id, document_id: c.document_id, query: q })) {
        found.push({ ...r, status: 'approved' });
      }
    }
    for (const m of memoriesOf(reply)) {
      for (const r of rulesInText(m.text, { kind: 'memory', id: m.id, agent: m.agent, score: m.score, query: q })) {
        found.push({ ...r, status: m.metadata?.status === 'approved' ? 'approved' : 'proposed' });
      }
    }
  }
  // An approved spec beats a proposed one of the same id; otherwise the first found is kept.
  const byId = new Map();
  for (const r of found) {
    const have = byId.get(r.id);
    if (!have || (have.status === 'proposed' && r.status === 'approved')) byId.set(r.id, r);
  }
  return { rules: [...byId.values()], tokens, queries };
}

export async function review(meko, { cwd, base = 'HEAD', title = 'change', conversationId, change } = {}) {
  change ??= changeSince(cwd, base);
  const conv = conversationId || (await meko.conversation(`review: ${title}`, { kind: 'review', base }));
  const { rules, tokens, queries } = await retrieveRules(meko, conv, change);
  const all = checkChange(dedupeRules(rules), change);
  const status = new Map(rules.map((r) => [r.id, r.status]));
  const blocking = all.filter((v) => status.get(v.rule) !== 'proposed');
  const warnings = all.filter((v) => status.get(v.rule) === 'proposed');
  const verdict = blocking.length ? 'CHANGES REQUESTED' : 'APPROVED';
  const report = renderReport({ title, verdict, change, rules, blocking, warnings, tokens });

  const art = await meko.putArtifact(conv, `review-${slug(title)}.md`, report);
  await meko.addTurn(conv, {
    input: `Review "${title}" against the team's datapack.\n${change.stat || describeChange(change)}`.slice(0, 4000),
    output: `${verdict}: ${blocking.length} blocking, ${warnings.length} warnings.\n` +
      blocking.map((v) => `- ${v.rule} ${v.path}${v.line ? ':' + v.line : ''} ${v.message}`).join('\n'),
    reasoning: `Searched the datapack ${queries.length} times and found ${rules.length} checkable rules ` +
      `(${rules.filter((r) => r.status === 'approved').length} approved, ${rules.filter((r) => r.status === 'proposed').length} proposed). ` +
      `Approved rules block; proposed decisions only warn until a person approves them.`,
    plan: [
      'Search the datapack for standards that apply to each changed file.',
      'Run each retrieved rule\'s machine check on the added lines and new files.',
      'Save the report as an artifact and this turn as the decision trace.',
    ],
    metadata: {
      kind: 'review',
      verdict,
      rules_used: rules.map((r) => ({ id: r.id, status: r.status, from: r.source?.kind, ref: r.source?.memory_id || r.source?.id })),
      violations: blocking.map(({ rule, path, line }) => ({ rule, path, line })),
      warnings: warnings.map(({ rule, path, line }) => ({ rule, path, line })),
      artifact: art.content_hash,
      context_tokens_sent: tokens.sent,
    },
  });
  return { verdict, blocking, warnings, rules, report, conversationId: conv, artifact: art, tokens };
}

export function renderReport({ title, verdict, change, rules, blocking, warnings, tokens }) {
  const line = (v) => `- **${v.rule}** ${v.title ? '(' + v.title + ') ' : ''}\`${v.path}${v.line ? ':' + v.line : ''}\` ${v.message} — from ${v.source?.kind || '?'} ${v.source?.memory_id || v.source?.id || ''}`;
  return [
    `# Ratchet review: ${title}`,
    '',
    `**${verdict}** · ${change.files.length} files · ${rules.length} rules retrieved from Meko · ~${tokens.sent} context tokens sent in ${tokens.searches} searches`,
    '',
    '## Blocking',
    blocking.length ? blocking.map(line).join('\n') : '_None._',
    '',
    '## Warnings (proposed decisions, not yet approved)',
    warnings.length ? warnings.map(line).join('\n') : '_None._',
    '',
    '## Rules applied',
    rules.map((r) => `- ${r.id} ${r.title || ''} [${r.status}, ${r.source?.kind}]`).join('\n') || '_None found._',
    '',
  ].join('\n');
}

/** Meko's estimate: {total_tokens, tokens_saved, <source>: {tokens_sent, tokens_saved}}. */
export function tokensSent(ts) {
  if (!ts) return 0;
  if (typeof ts.total_tokens === 'number') return ts.total_tokens;
  return Object.values(ts).reduce((s, v) => s + (typeof v === 'object' && v ? Number(v.tokens_sent) || 0 : 0), 0);
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'change';
