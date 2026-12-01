import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Meko, MekoError, parseRpcBody, unwrapToolResult, memoriesOf, mekoTarget } from '../src/meko.js';
import { fakeMeko } from './fake-meko.js';

test('replies: JSON, SSE, in-band errors, plain-text errors', () => {
  assert.deepEqual(parseRpcBody('{"a":1}'), { a: 1 });
  assert.deepEqual(parseRpcBody('event: message\ndata: {"a":2}\n\n'), { a: 2 });
  assert.throws(() => unwrapToolResult('t', { content: [{ type: 'text', text: '{"error":"not_found","detail":"x"}' }] }), (e) => e instanceof MekoError && e.code === 'not_found');
  assert.throws(() => unwrapToolResult('t', { isError: true, content: [{ type: 'text', text: 'Error: metadata must be a valid JSON string.' }] }), MekoError);
  assert.deepEqual(unwrapToolResult('t', { structuredContent: { result: '{"ok":true}' } }), { ok: true });
});

test('target: env token wins, else MEKO_HOME/client.token', () => {
  assert.deepEqual(mekoTarget({ MEKO_URL: 'http://h:1/', MEKO_TOKEN: 'abc' }), { url: 'http://h:1', token: 'abc' });
  assert.equal(mekoTarget({ MEKO_HOME: '/nonexistent' }).token, '');
});

test('client fills datapack and agent, saves and finds a memory, promotes it to knowledge', async () => {
  const f = fakeMeko();
  const m = new Meko({ transport: f.transport, upload: f.upload, agentId: 'claude_code:demo' });
  const setup = await m.conversation('setup');
  const { datapack_id } = await m.call('datapack_create', { name: 'ratchet/demo', conversation_id: setup });
  m.datapackId = datapack_id;
  const conv = await m.conversation('t');
  const id = await m.addMemory(conv, 'D1: ids come from newId()', { kind: 'decision' });
  const found = memoriesOf(await m.search(conv, 'how are ids made newId'));
  assert.equal(found[0].id, id);
  assert.equal(found[0].metadata.kind, 'decision');
  assert.equal(f.state.memories[0].agent_id, 'claude_code:demo');
  const p = await m.promote(conv, [id]);
  assert.deepEqual(p.inserted_ids, [id]);
  const after = await m.search(conv, 'ids newId');
  assert.equal(after.results.memory.length, 0);
  assert.equal(after.results.knowledge_base[0].metadata_filters.memory_id, id);
  await assert.rejects(m.call('conversation_add_message', { input: 'x', output: 'y' }), (e) => e.code === 'conversation_id_required');
});

test('artifacts round-trip', async () => {
  const m = new Meko({ transport: fakeMeko().transport });
  const c = await m.conversation('a');
  const put = await m.putArtifact(c, 'r.md', '# hi');
  assert.equal((await m.getArtifact(c, put.content_hash)).text, '# hi');
});
