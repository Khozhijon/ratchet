// What blocked reviews teach: which approved rules agents have broken. A blocked review saves one
// memory per broken rule, and the team decision log lists those rules. A memory contributes only a
// rule id: the words come from the approved rule, so nothing written into a memory reaches an agent.
const PREFIX = 'ratchet-lesson:';

export const lessonText = (rule, path, review) => `${PREFIX} ${JSON.stringify({ rule, path, review })}`;

/** rule id -> number of reviews that found it broken. */
export async function lessonCounts(meko, conversationId) {
  const all = (await meko.call('memory_get_all', { conversation_id: conversationId })).memories || [];
  const seen = new Map();
  for (const m of all) {
    const text = String(m.data ?? m.memory ?? '');
    if (!text.startsWith(PREFIX)) continue;
    try {
      const { rule, review } = JSON.parse(text.slice(PREFIX.length));
      if (!seen.has(rule)) seen.set(rule, new Set());
      seen.get(rule).add(review);
    } catch {
      // not one of ours
    }
  }
  return new Map([...seen].map(([rule, reviews]) => [rule, reviews.size]));
}

const how = (r) =>
  r.forbid ? `${r.files || '**'} must not match /${r.forbid}/` :
  r.require ? `${r.files || '**'} must contain /${r.require}/` :
  r.sibling ? `every new ${r.files} needs ${r.sibling}` :
  r.name ? `new file names must match /${r.name}/` : '';

export function lessonLines(counts, rules) {
  return rules
    .filter((r) => r.status !== 'proposed' && counts.has(r.id))
    .sort((a, b) => counts.get(b.id) - counts.get(a.id))
    .map((r) => `- ${r.id}${r.title ? ' ' + r.title : ''}: ${how(r)} (broken in ${counts.get(r.id)} ${counts.get(r.id) === 1 ? 'review' : 'reviews'})`);
}
