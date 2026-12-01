import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rulesInText, globToRegExp, checkChange, parseDiff, siblingPath, checkLine } from '../src/rules.js';

const std = readFileSync(new URL('../demo/tiny-ledger/standards/01-coding-standards.md', import.meta.url), 'utf8');

test('the demo standards carry ten checkable rules, R1 to R10', () => {
  const rules = rulesInText(std);
  assert.deepEqual(rules.map((r) => r.id), ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10']);
  for (const r of rules) for (const k of ['forbid', 'require', 'when', 'name']) if (r[k]) new RegExp(r[k]);
});

test('every decision in the scenario round-trips through a check line', () => {
  const sc = JSON.parse(readFileSync(new URL('../demo/scenario.json', import.meta.url), 'utf8'));
  for (const t of sc.tasks.filter((t) => t.decision)) {
    const [r] = rulesInText(`${t.decision.id}: x\n${checkLine({ id: t.decision.id, ...t.decision.check })}`);
    assert.equal(r.id, t.decision.id);
  }
});

test('a mistyped check line is skipped, not fatal', () => {
  assert.deepEqual(rulesInText('ratchet-check: {nope}\nratchet-check: {"id":"X1"}').map((r) => r.id), ['X1']);
});

test('globs', () => {
  assert.ok(globToRegExp('src/**/*.js').test('src/a.js'));
  assert.ok(globToRegExp('src/**/*.js').test('src/lib/a.js'));
  assert.ok(!globToRegExp('src/*.js').test('src/lib/a.js'));
  assert.ok(globToRegExp('{src,test}/**/*.js').test('test/routes/a.test.js'));
  assert.ok(!globToRegExp('package.json').test('xpackage.json'));
});

const file = (path, added, { isNew = false, content } = {}) => ({ path, isNew, added: added.map((text, i) => ({ line: i + 1, text })), content: content ?? added.join('\n') });

test('forbid, exclude, require with when, name and sibling', () => {
  const rules = rulesInText(std);
  const change = {
    files: [
      file('src/routes/Members.js', ["import { x } from 'y';", "export const routes = [{ method: 'POST', path: '/m', handler: async (ctx) => { console.log(ctx.body); return x; } }];"], { isNew: true }),
      file('src/lib/log.js', ['console.log(1)']),
      file('src/routes/ok.js', ["export const routes = []; const now = Date.now();"]),
    ],
    exists: () => false,
  };
  const v = checkChange(rules, change);
  const got = v.map((x) => `${x.rule}@${x.path}`).sort();
  assert.deepEqual(got, ['R10@src/routes/Members.js', 'R2@src/routes/Members.js', 'R4@src/routes/Members.js', 'R6@src/routes/ok.js', 'R7@src/routes/Members.js'].sort());
});

test('a rule restated later (a decision tightening it) replaces the earlier spec', () => {
  const v = checkChange([{ id: 'A', files: '**', forbid: 'foo' }, { id: 'A', files: '**', forbid: 'bar' }], { files: [file('a.js', ['foo', 'bar'])], exists: () => true });
  assert.deepEqual(v.map((x) => x.line), [2]);
});

test('parseDiff reads new files and added lines with their numbers', () => {
  const d = `diff --git a/src/a.js b/src/a.js
new file mode 100644
--- /dev/null
+++ b/src/a.js
@@ -0,0 +1,2 @@
+one
+two
diff --git a/b.js b/b.js
--- a/b.js
+++ b/b.js
@@ -3 +3,0 @@
-gone
@@ -10,0 +11 @@
+eleven
diff --git a/c.js b/c.js
deleted file mode 100644
--- a/c.js
+++ /dev/null
@@ -1 +0,0 @@
-x
`;
  const f = parseDiff(d);
  assert.deepEqual(f.map((x) => [x.path, x.isNew, x.added.map((a) => a.line)]), [['src/a.js', true, [1, 2]], ['b.js', false, [11]]]);
});

test('sibling paths', () => {
  assert.equal(siblingPath('test/routes/{name}.test.js', 'src/routes/members.js'), 'test/routes/members.test.js');
});

test('agent MCP config sends a bearer header only when there is a token', async () => {
  const { mekoServer } = await import('../src/agents.js');
  assert.deepEqual(mekoServer({ url: 'http://127.0.0.1:7777', token: '' }, { type: 'http' }), { type: 'http', url: 'http://127.0.0.1:7777/mcp' });
  assert.equal(mekoServer({ url: 'http://x', token: 't' }).headers.Authorization, 'Bearer t');
});

test('Claude stream-json: MCP status, Meko tool calls and the result are read', async () => {
  const { parseClaudeStream } = await import('../src/agents.js');
  const out = [
    { type: 'system', subtype: 'init', mcp_servers: [{ name: 'meko', status: 'connected' }] },
    { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__meko__context_search' }, { type: 'text', text: 'x' }] } },
    { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit' }] } },
    { type: 'result', result: 'done', is_error: false, usage: { input_tokens: 5, output_tokens: 2 }, total_cost_usd: 0.01, num_turns: 3 },
  ].map((e) => JSON.stringify(e)).join('\n');
  const j = parseClaudeStream(out);
  assert.equal(j.mcp.meko, 'connected');
  assert.deepEqual(j.tools, ['mcp__meko__context_search', 'Edit']);
  assert.equal(j.result, 'done');
  assert.equal(j.costUsd, 0.01);
});

test('Kiro stream-json: credits and the MCP calls in usedTools are read', async () => {
  const { parseKiroStream } = await import('../src/agents.js');
  const ev = { type: 'sessionUpdate', data: { update: { _meta: { kiro: { promptTurnSummaries: [{ usage: 0.6, usedTools: ['load_resource', 'tool_call', 'read_file', 'tool_call'] }], kind: 'turn_completion' } } } } };
  const usage = { kind: 'session_usage', credits: [{ usage: 0.6 }] };
  const r = parseKiroStream([JSON.stringify(ev), JSON.stringify(usage)].join('\n'));
  assert.equal(r.toolNames.filter((t) => t === 'tool_call').length, 2);
  assert.equal(r.credits, 0.6);
});
