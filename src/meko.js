// A small Meko client: MCP over Streamable HTTP (stateless JSON-RPC), the same tools on local
// Meko (http://127.0.0.1:7777/mcp) and on Meko Cloud. No dependencies.
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const mimeOf = (f) => (/\.md$/.test(f) ? 'text/markdown' : /\.json$/.test(f) ? 'application/json' : /\.html?$/.test(f) ? 'text/html' : 'text/plain');

export class MekoError extends Error {
  constructor(code, detail, tool) {
    super(`${tool ? tool + ': ' : ''}${code}${detail ? ' (' + detail + ')' : ''}`);
    this.code = code;
    this.detail = detail;
    this.tool = tool;
  }
}

/** Where Meko is and how to reach it: env first, then the local install's token file. */
export function mekoTarget(env = process.env) {
  const url = (env.MEKO_URL || 'http://127.0.0.1:7777').replace(/\/+$/, '');
  let token = env.MEKO_TOKEN || '';
  if (!token) {
    const home = env.MEKO_HOME || join(homedir(), '.meko');
    const file = join(home, 'client.token');
    if (existsSync(file)) token = readFileSync(file, 'utf8').trim();
  }
  return { url, token };
}

/** fetch, with an error a person can act on instead of "fetch failed". */
async function send(url, options) {
  try {
    return await fetch(url, options);
  } catch (e) {
    throw new MekoError('UNREACHABLE', `cannot reach Meko at ${new URL(url).origin}. Is it running? Start it with \`meko start\`, or set MEKO_URL. ${e.cause?.code || e.message}`);
  }
}

/** The HTTP transport: one JSON-RPC message in, one parsed reply out. */
export function httpTransport({ url, token }) {
  const endpoint = url.endsWith('/mcp') ? url : url + '/mcp';
  return async (message) => {
    const res = await send(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': '2025-06-18',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(message),
    });
    if (res.status === 202) return null; // a notification
    const text = await res.text();
    if (!res.ok) throw new MekoError(`HTTP_${res.status}`, text.slice(0, 300));
    return parseRpcBody(text);
  };
}

/** A reply is JSON, or (from servers that stream) SSE whose last data line is the JSON. */
export function parseRpcBody(text) {
  const t = text.trim();
  if (t.startsWith('{')) return JSON.parse(t);
  const data = t.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim());
  if (!data.length) throw new MekoError('BAD_REPLY', t.slice(0, 200));
  return JSON.parse(data[data.length - 1]);
}

/** Meko replies with the tool's JSON as text; an error a caller can act on is {error, detail}. */
export function unwrapToolResult(tool, result) {
  if (!result) throw new MekoError('EMPTY_REPLY', '', tool);
  const text = result.structuredContent?.result ?? (result.content || []).map((c) => c.text || '').join('');
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    if (result.isError || /^Error:/.test(text)) throw new MekoError('TOOL_ERROR', text, tool);
    return text;
  }
  if (body && typeof body === 'object' && !Array.isArray(body) && typeof body.error === 'string') {
    throw new MekoError(body.error, body.detail, tool);
  }
  if (result.isError) throw new MekoError('TOOL_ERROR', text, tool);
  return body;
}

export class Meko {
  /**
   * @param {object} o
   * @param {(msg:object)=>Promise<object|null>} [o.transport] for tests; default is HTTP
   * @param {string} [o.datapackId] the datapack every call names unless it says otherwise
   * @param {string} [o.agentId] who is calling, `<client>:<project>`
   */
  constructor({ transport, upload, rest, datapackId = '', agentId = 'ratchet', env = process.env } = {}) {
    this.transport = transport || httpTransport(mekoTarget(env));
    this.upload = upload || null; // tests post the file somewhere else than fetch
    this.restOverride = rest || null;
    this.datapackId = datapackId;
    this.agentId = agentId;
    this.nextId = 1;
    this.ready = null;
    this.calls = []; // what this process asked Meko, for the trace shown to people
  }

  async rpc(method, params) {
    const reply = await this.transport({ jsonrpc: '2.0', id: this.nextId++, method, params });
    if (reply?.error) throw new MekoError(`RPC_${reply.error.code}`, reply.error.message, params?.name);
    return reply?.result;
  }

  async init() {
    this.ready ??= (async () => {
      const r = await this.rpc('initialize', {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'ratchet', version: '0.1.0' },
      });
      await this.transport({ jsonrpc: '2.0', method: 'notifications/initialized' });
      return r;
    })();
    return this.ready;
  }

  /** Call a tool; fills in datapack_id and agent_id unless given. */
  async call(name, args = {}) {
    await this.init();
    const full = { ...args };
    if (this.datapackId && !('datapack_id' in full) && !NO_DATAPACK.has(name)) full.datapack_id = this.datapackId;
    if (this.agentId && !('agent_id' in full) && !NO_AGENT.has(name)) full.agent_id = this.agentId;
    const started = Date.now();
    const result = await this.rpc('tools/call', { name, arguments: full });
    const body = unwrapToolResult(name, result);
    this.calls.push({ tool: name, ms: Date.now() - started, query: full.query });
    return body;
  }

  // --- thin, named wrappers for what Ratchet uses ---

  /**
   * Every unpromoted memory in the datapack. The `memory_get_all` tool returns only the newest 20 and
   * takes no page (seen on local Meko 1.20261126.1), so this pages through the REST listing, and
   * uses the tool only where that listing is not there.
   */
  async memories(conversationId) {
    try {
      const all = [];
      for (let page = 1; page <= 100; page++) {
        const r = await this.rest(`/memories?datapack_id=${this.datapackId}&page=${page}&page_size=100`);
        const d = r.data || r;
        if (!Array.isArray(d.memories)) throw new MekoError('NO_LISTING', 'no memory listing');
        all.push(...d.memories);
        if (!(d.total_pages > page)) break;
      }
      return all;
    } catch {
      return (await this.call('memory_get_all', { conversation_id: conversationId })).memories || [];
    }
  }

  /** Every approved (promoted) memory, paging the REST listing 100 at a time. */
  async promoted() {
    const all = [];
    for (let page = 1; page <= 100; page++) {
      const r = await this.rest(`/promoted-memories?datapack_id=${this.datapackId}&page=${page}&page_size=100`);
      const d = r.data || r;
      all.push(...(d.promoted_memories || []));
      if (!(d.total_pages > page)) break;
    }
    return all;
  }

  async conversation(title, metadata = {}, sessionId = '') {
    const r = await this.call('conversation_create', {
      title,
      metadata: JSON.stringify(metadata),
      ...(sessionId ? { session_id: sessionId } : {}),
    });
    return r.id;
  }

  addTurn(conversationId, { input, output, reasoning, plan, metadata }) {
    return this.call('conversation_add_message', {
      conversation_id: conversationId,
      input,
      output,
      ...(reasoning ? { reasoning } : {}),
      ...(plan?.length ? { plan } : {}),
      ...(metadata ? { metadata: JSON.stringify(metadata) } : {}),
    });
  }

  search(conversationId, query, { limit = 8, source = 'auto' } = {}) {
    return this.call('context_search', { conversation_id: conversationId, query, limit, force_source: source });
  }

  async addMemory(conversationId, text, metadata) {
    const r = await this.call('memory_add', {
      conversation_id: conversationId,
      text,
      metadata: JSON.stringify(metadata || {}),
    });
    return r.results?.[0]?.id;
  }

  promote(conversationId, memoryIds) {
    return this.call('memory_promote', { conversation_id: conversationId, memory_ids: memoryIds });
  }

  putArtifact(conversationId, filename, content, contentType = 'text/markdown') {
    return this.call('artifact_put', {
      conversation_id: conversationId,
      filename,
      content_type: contentType,
      content_base64: Buffer.from(content).toString('base64'),
    });
  }

  async getArtifact(conversationId, contentHash) {
    const r = await this.call('artifact_get', { conversation_id: conversationId, content_hash: contentHash });
    return { ...r, text: Buffer.from(r.content_base64 || '', 'base64').toString('utf8') };
  }

  uploadFile(conversationId, path) {
    return this.call('knowledgebase_upload_file', { conversation_id: conversationId, path });
  }

  /** The upload Meko Cloud and local Meko both take: ask for a one-time link, then POST the file. */
  async uploadDocument(conversationId, path, env = process.env) {
    const bytes = readFileSync(path);
    const filename = path.split('/').pop();
    const r = await this.call('knowledgebase_upload_document', {
      conversation_id: conversationId,
      filename,
      size: bytes.length,
      content_hash: createHash('sha256').update(bytes).digest('hex'),
      content_head_base64: bytes.subarray(0, 3072).toString('base64'),
    });
    if (r.already_uploaded || !r.url) return { ...r, already_uploaded: true };
    if (this.upload) {
      await this.upload({ ...r, filename, bytes });
      return r;
    }
    const form = new FormData();
    for (const [k, v] of Object.entries(r.fields || {})) form.append(k, v);
    form.append('file', new Blob([bytes], { type: mimeOf(filename) }), filename);
    const target = new URL(r.url, mekoTarget(env).url + '/');
    const res = await send(target, { method: 'POST', body: form });
    if (!res.ok) throw new MekoError(`UPLOAD_HTTP_${res.status}`, (await res.text()).slice(0, 300), 'knowledgebase_upload_document');
    return r;
  }

  async metrics(days = 0) {
    const conversation_id = await this.conversation('metrics', { kind: 'metrics' });
    return this.call('datapack_metrics', { days, conversation_id });
  }

  /** Meko's REST API (/api/v1), for what MCP doesn't give: a conversation's turns with their calls. */
  async rest(path, { method = 'GET' } = {}, env = process.env) {
    if (this.restOverride) return this.restOverride(path, { method });
    const { url, token } = mekoTarget(env);
    const res = await send(`${url}/api/v1${path}`, { method, headers: token ? { authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new MekoError(`HTTP_${res.status}`, (await res.text()).slice(0, 300), path);
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  }
}

const NO_DATAPACK = new Set(['datapack_list', 'datapack_search', 'datapack_create']);
const NO_AGENT = new Set(['datapack_list', 'datapack_search', 'datapack_create', 'datapack_describe', 'datapack_metrics', 'datapack_update', 'datapack_delete']);

/** Memories come back in context_search's memory bucket and memory_search's results alike. */
export function memoriesOf(reply) {
  const list = reply?.results?.memory ?? reply?.results ?? [];
  return Array.isArray(list) ? list.map(normalizeMemory) : [];
}

export function normalizeMemory(m) {
  let metadata = m.metadata ?? {};
  if (typeof metadata === 'string') {
    try {
      metadata = JSON.parse(metadata);
    } catch {
      metadata = {};
    }
  }
  return { id: m.id, text: m.memory ?? m.data ?? m.text ?? '', score: m.score ?? null, agent: m.agent_id ?? '', metadata };
}

/** Knowledge-base chunks from context_search. */
export function chunksOf(reply) {
  const list = reply?.results?.knowledge_base ?? [];
  return Array.isArray(list) ? list : [];
}
