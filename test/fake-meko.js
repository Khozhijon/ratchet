// An in-memory stand-in for Meko's /mcp, with the reply shapes Meko documents, so the tests run
// without a server. Search is a plain word-overlap score: good enough to test the plumbing, not
// Meko's retrieval quality (the benchmark measures that against the real thing).
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';

const words = (s) => new Set((String(s).toLowerCase().match(/[a-z0-9_]{3,}/g) || []).map((w) => w.replace(/(?<=\w{3})s$/, '')));

export function fakeMeko() {
  const state = { datapacks: [], memories: [], promoted: [], chunks: [], conversations: [], turns: [], artifacts: new Map(), calls: [] };
  const defaultDp = { datapack_id: randomUUID(), datapack_name: 'default', description: '' };
  state.datapacks.push(defaultDp);
  const dp = (a) => a.datapack_id || defaultDp.datapack_id;
  const reply = (body) => ({ content: [{ type: 'text', text: JSON.stringify(body) }], structuredContent: { result: JSON.stringify(body) }, isError: false });
  const err = (code, detail) => reply({ error: code, detail });

  const tools = {
    datapack_list: (a) => !a.conversation_id ? { __err: ['conversation_id_required'] } : state.datapacks.filter((d) => !a.query || d.datapack_name.includes(a.query)),
    datapack_create: (a) => {
      if (!a.conversation_id) return { __err: ['conversation_id_required'] };
      const d = { datapack_id: randomUUID(), datapack_name: a.name, description: a.description || '' };
      state.datapacks.push(d);
      return { datapack_id: d.datapack_id, agent_id: a.agent_id || 'meko_agent', name: a.name };
    },
    conversation_create: (a) => {
      const c = { id: randomUUID().replace(/-/g, ''), title: a.title, agent_id: a.agent_id, datapack: dp(a), metadata: a.metadata };
      state.conversations.push(c);
      return c;
    },
    conversation_add_message: (a) => {
      if (!a.conversation_id) return { __err: ['conversation_id_required'] };
      const t = { ...a, metadata: a.metadata ? JSON.parse(a.metadata) : null };
      state.turns.push(t);
      return { status: 'accepted', message_id: randomUUID(), conversation_id: a.conversation_id };
    },
    memory_add: (a) => {
      if (!a.conversation_id) return { __err: ['conversation_id_required'] };
      const m = { id: randomUUID(), memory: a.text, agent_id: a.agent_id || 'meko_agent', metadata: a.metadata ? JSON.parse(a.metadata) : {}, datapack: dp(a), conversation_id: a.conversation_id };
      state.memories.push(m);
      return { results: [{ id: m.id, memory: m.memory, event: 'ADD', actor_id: m.agent_id, role: 'user' }] };
    },
    memory_get_all: (a) => ({ memories: state.memories.filter((m) => m.datapack === dp(a)).map((m) => ({ id: m.id, data: m.memory, agent_id: m.agent_id, conversation_id: m.conversation_id })) }),
    memory_promote: (a) => {
      const inserted = [];
      const missing = [];
      for (const id of a.memory_ids) {
        const i = state.memories.findIndex((m) => m.id === id);
        if (i < 0) {
          missing.push(id);
          continue;
        }
        const [m] = state.memories.splice(i, 1);
        state.chunks.push({ id: randomUUID(), datapack: m.datapack, chunk_text: m.memory, document_id: m.conversation_id, metadata_filters: { source: 'memory', agent_id: m.agent_id, memory_id: m.id } });
        state.promoted.push({ id: m.id, data: m.memory, agent_id: m.agent_id, datapack: m.datapack, created_at: new Date(Date.now() + state.promoted.length).toISOString() });
        inserted.push(id);
      }
      return { inserted_ids: inserted, updated_ids: [], not_found_ids: missing };
    },
    context_search: (a) => {
      const lim = a.limit || 10;
      // Words most texts share ("team", "rule") say nothing: drop them, as a ranker would.
      const texts = [...state.memories.map((m) => m.memory), ...state.chunks.map((c) => c.chunk_text)];
      // IDF weighting: a rare word ("randomuuid") outweighs words many texts share ("team").
      const qw = [...words(a.query)];
      const df = Object.fromEntries(qw.map((w) => [w, texts.filter((t) => words(t).has(w)).length]));
      const weight = (w) => Math.log((texts.length + 1) / (df[w] + 0.5));
      const total = qw.reduce((s, w) => s + Math.max(weight(w), 0), 0) || 1;
      const score = (q, t) => {
        const b = words(t);
        return qw.reduce((s, w) => s + (b.has(w) ? Math.max(weight(w), 0) : 0), 0) / total;
      };
      const mem = state.memories.filter((m) => m.datapack === dp(a)).map((m) => ({ ...m, score: score(a.query, m.memory) })).filter((m) => m.score > 0).sort((x, y) => y.score - x.score).slice(0, lim);
      const kb = state.chunks.filter((c) => c.datapack === dp(a)).map((c) => ({ ...c, distance: 1 - score(a.query, c.chunk_text) })).filter((c) => c.distance < 1).sort((x, y) => x.distance - y.distance).slice(0, lim);
      const sent = kb.length * 1000 + mem.length * 200;
      const baseline = Math.max(state.chunks.filter((c) => c.datapack === dp(a)).length * 1000, 10000);
      state.calls.push({ tool: 'context_search', query: a.query, n: kb.length + mem.length });
      return {
        results: {
          knowledge_base: kb.map(({ id, chunk_text, document_id, metadata_filters, distance }) => ({ id, chunk_text, document_id, metadata_filters, distance, match_type: 'hybrid' })),
          memory: mem.map((m) => ({ id: m.id, memory: m.memory, score: m.score, agent_id: m.agent_id, metadata: m.metadata })),
          conversation: { hits: [], thread: null },
        },
        token_savings: { total_tokens: sent, knowledge_base: { tokens_sent: kb.length * 1000, tokens_saved: 0 }, tokens_saved: Math.max(baseline - sent, 0) },
      };
    },
    knowledgebase_upload_file: (a) => {
      const text = readFileSync(a.path, 'utf8');
      const key = createHash('sha256').update(text).digest('hex');
      const doc = randomUUID();
      // Chunk on headings, as a section-aware splitter would.
      for (const part of text.split(/\n(?=#{2,3} )/)) state.chunks.push({ id: randomUUID(), datapack: dp(a), chunk_text: part, document_id: doc, metadata_filters: { filename: basename(a.path) } });
      return { datapack_id: dp(a), already_uploaded: false, key, status: 'completed' };
    },
    knowledgebase_upload_document: (a) => {
      state.pending ??= [];
      state.pending.push(a);
      return { datapack_id: dp(a), url: `/api/v1/knowledge-uploads/${a.content_hash}`, fields: { key: a.content_hash, datapack: dp(a) }, key: a.content_hash, already_uploaded: false };
    },
    knowledgebase_document_status: () => ({ status: 'completed' }),
    artifact_put: (a) => {
      const bytes = Buffer.from(a.content_base64, 'base64');
      const h = createHash('sha256').update(bytes).digest('hex');
      state.artifacts.set(h, { filename: a.filename, content_type: a.content_type, bytes });
      return { artifact_id: randomUUID(), content_hash: h, filename: a.filename, content_type: a.content_type, size_bytes: bytes.length, stored_in: 'db' };
    },
    artifact_get: (a) => {
      const x = state.artifacts.get(a.content_hash);
      if (!x) return { __err: ['ARTIFACT_NOT_FOUND'] };
      return { content_hash: a.content_hash, filename: x.filename, content_base64: x.bytes.toString('base64') };
    },
    datapack_metrics: () => ({ searches: state.calls.length, context_efficiency: { tokens_sent: 0, tokens_saved: 0, saved_pct: null } }),
  };

  // The file POST that follows knowledgebase_upload_document.
  const upload = async ({ fields, filename, bytes }) => {
    const text = bytes.toString('utf8');
    const doc = randomUUID();
    for (const part of text.split(/\n(?=#{2,3} )/)) state.chunks.push({ id: randomUUID(), datapack: fields.datapack, chunk_text: part, document_id: doc, metadata_filters: { filename } });
  };

  const transport = async (msg) => {
    if (!('id' in msg)) return null;
    if (msg.method === 'initialize') return { jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2025-06-18', serverInfo: { name: 'Meko (fake)', version: '0' }, capabilities: { tools: {} } } };
    if (msg.method !== 'tools/call') return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'no such method' } };
    const fn = tools[msg.params.name];
    if (!fn) return { jsonrpc: '2.0', id: msg.id, error: { code: -32602, message: `unknown tool ${msg.params.name}` } };
    const body = fn(msg.params.arguments || {});
    return { jsonrpc: '2.0', id: msg.id, result: body?.__err ? err(...body.__err) : reply(body) };
  };
  // The one REST listing Ratchet reads that MCP has no tool for.
  const rest = async (path) => {
    const m = /^\/promoted-memories\?datapack_id=([^&]+)(?:&page=(\d+))?(?:&page_size=(\d+))?/.exec(path);
    if (m) {
      const all = state.promoted.filter((x) => x.datapack === m[1]);
      const size = Number(m[3] || all.length || 1), page = Number(m[2] || 1);
      return { data: { promoted_memories: all.slice((page - 1) * size, page * size), total_pages: Math.max(1, Math.ceil(all.length / size)) } };
    }
    throw new Error(`fake Meko has no REST ${path}`);
  };
  return { transport, upload, rest, state };
}
