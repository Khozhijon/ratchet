// The review agent: checks a change against every rule the team's Meko datapack holds, not against
// a rules file. Each finding is cited by the standards file or memory it came from, and the review
// itself is saved back to Meko as a conversation turn (the decision trace) and an artifact.
// It is a program, not a model: the same change and datapack always give the same verdict.
import { changeSince, describeChange, git } from './git.js';
import { appliedRules, checkChange, rulesInText } from './rules.js';
import { loadConfig } from './init.js';
import { publishDecisionLog } from './learn.js';
import { lessonText } from './lessons.js';

/**
 * Every checkable rule the datapack holds, with where each came from. Nothing here is ranked:
 *   standards  the rule index artifact written by `ratchet init` (artifact_get)
 *   decisions  memories a person promoted (approved: they block)
 *   proposals  memories not yet approved (they only warn)
 * No memory replaces or retires a rule. Agents choose their own ids, so a memory that reuses one with a
 * different check is checked beside the first, as `R2~<memory>`, and listed in `.reused`.
 */
export async function loadRules(meko, conversationId, { rulesArtifact, promoted, retired = [] } = {}) {
  if (!rulesArtifact) throw new Error('no rule index in .ratchet.json: run `ratchet init` again');
  const index = JSON.parse((await meko.getArtifact(conversationId, rulesArtifact)).text);
  const approved = promoted ?? (await promotedMemories(meko));
  const all = (await meko.call('memory_get_all', { conversation_id: conversationId })).memories || [];
  // A standard the team retired in .ratchet.json (a commit, never a memory) is left out.
  const byId = new Map(index.filter((r) => !retired.includes(r.id)).map((r) => [r.id, { ...r, status: 'approved' }]));
  const reused = [];
  const add = (rule, status) => {
    const first = byId.get(rule.id);
    if (!first) return byId.set(rule.id, { ...rule, status });
    if (sameCheck(first, rule)) return; // the same decision saved twice
    const id = `${rule.id}~${String(rule.source.id).slice(0, 6)}`;
    byId.set(id, { ...rule, id, status });
    reused.push({ ...rule, id, was: rule.id });
  };
  const oldestFirst = (a, b) => String(a.created_at).localeCompare(String(b.created_at));
  const approvedIds = new Set(approved.map((m) => m.id));
  for (const m of [...approved].sort(oldestFirst)) {
    for (const r of rulesInText(m.data, { kind: 'promoted_memory', id: m.id, agent: m.agent_id })) add(r, 'approved');
  }
  for (const m of all.filter((m) => !approvedIds.has(m.id)).sort(oldestFirst)) {
    for (const r of rulesInText(m.data ?? m.memory, { kind: 'memory', id: m.id, agent: m.agent_id })) add(r, 'proposed');
  }
  const rules = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  return Object.assign(rules, { reused });
}

const sameCheck = (a, b) => ['files', 'exclude', 'forbid', 'require', 'when', 'name', 'sibling'].every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));

export async function promotedMemories(meko) {
  const r = await meko.rest(`/promoted-memories?datapack_id=${meko.datapackId}&page_size=100`);
  return r.data?.promoted_memories || [];
}

const cite = (r) => `${r.id} (${r.source?.kind === 'knowledge' ? r.source.id : `${r.source?.kind?.replace('_', ' ')} ${String(r.source?.id).slice(0, 8)}${r.source?.agent ? ' by ' + r.source.agent : ''}`})`;

/**
 * `.ratchet.json` as it was at the base commit, so the change under review cannot choose its own
 * rule index. Before the file is first committed, the one on disk is used.
 */
export function configAt(cwd, base = 'HEAD') {
  try {
    return JSON.parse(git(cwd, 'show', `${base}:./.ratchet.json`));
  } catch {
    return loadConfig(cwd);
  }
}

export async function review(meko, { cwd, base = 'HEAD', title = 'change', conversationId, change, rulesArtifact, promoted, lessons = true } = {}) {
  change ??= changeSince(cwd, base);
  const config = configAt(cwd, base);
  const retired = config?.retired || [];
  const conv = conversationId || (await meko.conversation(`review: ${title}`, { kind: 'review', base }));
  const rules = await loadRules(meko, conv, { rulesArtifact: rulesArtifact ?? config?.rules_artifact, promoted, retired });
  const bad = [];
  const all = checkChange(rules, change, { onBadRule: (rule, e) => bad.push({ rule, why: e.message }) });
  const applied = appliedRules(rules, change).filter((r) => !bad.some((b) => b.rule.id === r.id));
  const skipped = bad.map((b) => `${cite(b.rule)}: its pattern is not valid (${b.why})`);
  const reused = rules.reused.map((r) => `${cite(r)}: reuses the id ${r.was}; it replaces nothing and is checked beside it`);
  const status = new Map(rules.map((r) => [r.id, r.status]));
  const blocking = all.filter((v) => status.get(v.rule) !== 'proposed');
  const warnings = all.filter((v) => status.get(v.rule) === 'proposed');
  const verdict = blocking.length ? 'CHANGES REQUESTED' : 'APPROVED';
  const report = renderReport({ title, verdict, change, rules, applied, blocking, warnings, skipped, reused, retired });

  const art = await meko.putArtifact(conv, `review-${slug(title)}.md`, report);
  const used = [...new Set(all.map((v) => v.rule))].map((id) => cite(rules.find((r) => r.id === id)));
  await meko.addTurn(conv, {
    input: `Review "${title}" against the team's datapack.\n${change.stat || describeChange(change)}`.slice(0, 4000),
    output: `${verdict}: ${blocking.length} blocking, ${warnings.length} warnings.\n` +
      blocking.map((v) => `- ${v.rule} ${v.path}${v.line ? ':' + v.line : ''} ${v.message}`).join('\n'),
    reasoning: `Read ${rules.length} rules (${rules.filter((r) => r.status === 'approved').length} approved, ` +
      `${rules.filter((r) => r.status === 'proposed').length} proposed). Applied to these files: ` +
      `${applied.map(cite).join(', ') || 'none'}. Broken: ${used.join(', ') || 'none'}. ` +
      (skipped.length ? `Not checked: ${skipped.join('; ')}. ` : '') +
      (reused.length ? `Reused ids: ${reused.join('; ')}. ` : '') +
      `Report artifact: ${art.content_hash}`,
    plan: [
      'Read every rule from the datapack: the rule index artifact, promoted memories, proposals.',
      'Run each rule\'s machine check on the added lines and new files.',
      'Save the report as an artifact and this turn as the decision trace.',
    ],
    metadata: {
      kind: 'review',
      verdict,
      rules_used: applied.map((r) => ({ id: r.id, status: r.status, from: r.source?.kind, ref: r.source?.memory_id || r.source?.id })),
      violations: blocking.map(({ rule, path, line }) => ({ rule, path, line })),
      warnings: warnings.map(({ rule, path, line }) => ({ rule, path, line })),
      artifact: art.content_hash,
    },
  });
  // A blocked review teaches the next agent: the broken rules go into the team decision log.
  let learned = [];
  let lessonError = null;
  if (lessons && blocking.length) {
    try {
      const broken = new Map(blocking.map((v) => [v.rule, v.path]));
      for (const [rule, path] of broken) await meko.addMemory(conv, lessonText(rule, path, conv), { kind: 'lesson', rule_id: rule });
      await publishDecisionLog(meko, conv, { rules });
      learned = [...broken.keys()];
    } catch (e) {
      lessonError = e.message; // the verdict stands either way
    }
  }
  return { verdict, blocking, warnings, rules, report, conversationId: conv, artifact: art, learned, lessonError };
}

export function renderReport({ title, verdict, change, rules, applied = [], blocking, warnings, skipped = [], reused = [], retired = [] }) {
  const line = (v) => `- **${v.rule}** ${v.title ? '(' + v.title + ') ' : ''}\`${v.path}${v.line ? ':' + v.line : ''}\` ${v.message} — from ${v.source?.kind === 'knowledge' ? v.source.id : `${v.source?.kind || '?'} ${String(v.source?.id || '').slice(0, 8)}`}`;
  const count = (k) => rules.filter((r) => r.source?.kind === k).length;
  return [
    `# Ratchet review: ${title}`,
    '',
    `**${verdict}** · ${change.files.length} files · ${rules.length} rules from Meko (${count('knowledge')} standards, ${count('promoted_memory')} approved decisions, ${count('memory')} proposals) · no model tokens`,
    '',
    '## Blocking',
    blocking.length ? blocking.map(line).join('\n') : '_None._',
    '',
    '## Warnings (proposed decisions, not yet approved)',
    warnings.length ? warnings.map(line).join('\n') : '_None._',
    '',
    '## Applied to this change',
    applied.map((r) => `- ${[...blocking, ...warnings].some((v) => v.rule === r.id) ? 'broken' : 'passed'}: ${cite(r)}${r.title ? ' ' + r.title : ''}`).join('\n') || '_No rule looks at these files._',
    '',
    ...(skipped.length ? ['## Not checked', ...skipped.map((s) => `- ${s}`), ''] : []),
    ...(reused.length ? ['## Reused ids', ...reused.map((s) => `- ${s}`), ''] : []),
    ...(retired.length ? ['## Retired standards', `Not checked, by .ratchet.json at the base commit: ${retired.join(', ')}`, ''] : []),
  ].join('\n');
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'change';
