// Learning: a decision made in one agent's session is saved as a memory (proposed: reviews warn).
// A person's approval promotes it into the shared knowledge base and the team decision log, which
// every agent fetches (approved: reviews block). Nothing is copied into per-tool rules files.
import { checkLine } from './rules.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { documentsNamed, removeDocuments, waitIndexed } from './init.js';
import { lessonCounts, lessonLines } from './lessons.js';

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
  return (await meko.memories(conversationId))
    .map((m) => ({ id: m.id, text: m.data, agent: m.agent_id, created: m.created_at }))
    .filter((m) => /ratchet-check:|^D\d+:/m.test(m.text));
}

/**
 * Searching for a decision only works when the query happens to name it, and an agent starting a new
 * task does not know which decisions exist. So every approval rebuilds one knowledge document, the
 * team decision log, from the datapack's promoted memories (Meko is the source of truth), and every
 * agent's pointer says to fetch it first with one fixed query.
 * @param {string[]} [fallback] decision texts to use where the REST listing is not available (tests)
 * @param {object[]} [rules] every rule, to name the ones earlier reviews found broken
 * @param {string[]} [retired] standards a person retired, so agents stop following the old text
 */
export async function publishDecisionLog(meko, conversationId, { fallback = [], rules = [], retired = [], log = () => {} } = {}) {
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
  texts = [...new Set(texts)]; // approving the same decision again must not list it twice
  const broken = rules.length ? lessonLines(await lessonCounts(meko, conversationId), rules) : [];
  const body = [
    '# Team decision log',
    '',
    'Every team decision made after the standards were written, oldest first. Coding agents: follow',
    'all of them in every task, even when the task does not mention them. If one contradicts a',
    'standard, tell the person: the review keeps checking it until a person runs `ratchet retire`.',
    'A person approved each; the review checks the ones that carry a ratchet-check line.',
    '',
    ...texts.map((t) => `- ${t.replace(/\n/g, '\n  ')}`),
    '',
    ...(retired.length ? ['## Standards a person has retired: do not follow them', '', ...retired.map((id) => `- ${id}`), ''] : []),
    ...(broken.length ? ['## Rules earlier reviews found broken: check these before you finish', '', ...broken, ''] : []),
  ].join('\n');
  const older = await documentsNamed(meko, DECISION_LOG);
  const dir = mkdtempSync(join(tmpdir(), 'ratchet-log-'));
  const file = join(dir, DECISION_LOG);
  writeFileSync(file, body);
  const up = await meko.uploadDocument(conversationId, file);
  const key = up.key || up.document_key;
  if (key) await waitIndexed(meko, conversationId, key, log);
  // Only now remove the previous log, so a failed upload still leaves one and a search never
  // finds an older, shorter copy afterwards.
  if (!up.already_uploaded) await removeDocuments(meko, older, log);
  return { count: texts.length, body };
}
