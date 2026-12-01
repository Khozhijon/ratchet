// Learning: a decision made in one agent's session becomes a memory every agent can find at once
// (proposed: reviews warn), and a person's approval promotes it into the shared knowledge base
// (approved: reviews block). Nothing is copied into per-tool rules files.
import { checkLine } from './rules.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { waitIndexed } from './init.js';

export const DECISION_LOG = 'team-decision-log.md';

/**
 * @param {import('./meko.js').Meko} meko
 * @param {{id:string,title:string,text:string,check?:object,conversationId:string,by?:string}} d
 */
export async function proposeDecision(meko, { id, title, text, check, conversationId, by }) {
  const body = `${id}: ${title}. ${text}` + (check ? `\n${checkLine({ id, title, ...check })}` : '');
  const memoryId = await meko.addMemory(conversationId, body, {
    kind: 'decision',
    status: 'proposed',
    rule_id: id,
    learned_by: by || meko.agentId,
  });
  return { memoryId, text: body };
}

/** A person approves: the memory is promoted into the datapack's shared knowledge. */
export async function approveDecisions(meko, conversationId, memoryIds) {
  const r = await meko.promote(conversationId, memoryIds);
  return { promoted: [...(r.inserted_ids || []), ...(r.updated_ids || [])], notFound: r.not_found_ids || [] };
}

/** Proposed decisions waiting for a person, newest first. */
export async function pendingDecisions(meko, conversationId) {
  const r = await meko.call('memory_get_all', { conversation_id: conversationId });
  return (r.memories || [])
    .map((m) => ({ id: m.id, text: m.data, agent: m.agent_id, created: m.created_at }))
    .filter((m) => /ratchet-check:|^D\d+:/m.test(m.text));
}

/**
 * Searching for a decision only works when the query happens to name it, and an agent starting a new
 * task does not know which decisions exist. So every approval rebuilds one knowledge document, the
 * team decision log, from the datapack's promoted memories (Meko is the source of truth), and every
 * agent's pointer says to fetch it first with one fixed query.
 * @param {string[]} [fallback] decision texts to use where the REST listing is not available (tests)
 */
export async function publishDecisionLog(meko, conversationId, { fallback = [], log = () => {} } = {}) {
  let texts = fallback;
  try {
    const r = await meko.rest(`/promoted-memories?datapack_id=${meko.datapackId}&page_size=100`);
    const list = r.data?.promoted_memories || [];
    texts = list
      .filter((m) => /ratchet-check:|^D\d+:/m.test(m.data || ''))
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
      .map((m) => m.data);
  } catch (e) {
    if (!fallback.length) throw e;
  }
  const body = [
    '# Team decision log',
    '',
    'Every team decision made after the standards were written, oldest first. Coding agents: follow',
    'all of them in every task, even when the task does not mention them. A decision overrides older',
    'standards text it contradicts. Approved by a person; checked by the review agent.',
    '',
    ...texts.map((t) => `- ${t.replace(/\n/g, '\n  ')}`),
    '',
  ].join('\n');
  // Remove the previous log so a search never finds an older, shorter copy.
  try {
    const docs = await meko.rest(`/datapacks/${meko.datapackId}/knowledge-bases/documents?q=${encodeURIComponent(DECISION_LOG)}&page_size=200`);
    const items = docs.data?.documents || docs.data?.items || docs.documents || [];
    for (const d of items.filter((d) => (d.filename || d.name || d.document_name) === DECISION_LOG)) {
      await meko.rest(`/datapacks/${meko.datapackId}/knowledge-bases/documents/${encodeURIComponent(d.document_id || d.id)}`, { method: 'DELETE' });
    }
  } catch (e) {
    log(`could not remove the old decision log: ${e.message}`);
  }
  const dir = mkdtempSync(join(tmpdir(), 'ratchet-log-'));
  const file = join(dir, DECISION_LOG);
  writeFileSync(file, body);
  const up = await meko.uploadDocument(conversationId, file);
  const key = up.key || up.document_key;
  if (key) await waitIndexed(meko, conversationId, key, log);
  return { count: texts.length, body };
}
