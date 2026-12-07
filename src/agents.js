// Coding agents the benchmark drives headless: Claude Code (`claude -p`) and Kiro CLI
// (`kiro-cli chat --no-interactive`). Each gets Meko only through its own MCP config for the run,
// so nothing is added to the user's global agent settings.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export function findClaude(env = process.env) {
  if (env.CLAUDE_BIN) return env.CLAUDE_BIN;
  for (const p of [join(homedir(), '.claude/local/claude'), join(homedir(), '.local/bin/claude'), '/opt/homebrew/bin/claude']) if (existsSync(p)) return p;
  const app = join(homedir(), 'Library/Application Support/Claude/claude-code');
  if (existsSync(app)) {
    const versions = readdirSync(app).filter((v) => /^\d/.test(v)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    for (const v of versions.reverse()) {
      for (const sub of readdirSync(join(app, v))) {
        const bin = join(app, v, sub, 'claude.app/Contents/MacOS/claude');
        if (existsSync(bin)) return bin;
      }
    }
  }
  return 'claude';
}

export const findKiro = (env = process.env) => env.KIRO_BIN || join(homedir(), '.local/bin/kiro-cli');

function run(cmd, args, { cwd, env, timeoutMs = 15 * 60 * 1000, input }) {
  return new Promise((resolve) => {
    const started = Date.now();
    const p = spawn(cmd, args, { cwd, env: { ...process.env, NO_COLOR: '1', ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    const t = setTimeout(() => p.kill('SIGTERM'), timeoutMs);
    if (input) p.stdin.end(input);
    else p.stdin.end();
    p.on('close', (code) => {
      clearTimeout(t);
      resolve({ code, out, err, ms: Date.now() - started });
    });
  });
}

/** Keep every run's prompt and raw output inside .git (never committed), for the record. */
function appendRunLog(cwd, agent, prompt, r) {
  try {
    appendFileSync(join(cwd, '.git', 'ratchet-runs.log'), `\n===== ${new Date().toISOString()} ${agent} exit=${r.code} ${r.ms}ms\n--- prompt\n${prompt}\n--- stdout\n${r.out.slice(-20000)}\n--- stderr\n${r.err.slice(-5000)}\n`);
  } catch {
    /* logging must never fail a run */
  }
}

/** Local Meko needs no token; an empty "Bearer " header makes it answer 401, so send one only when there is a token. */
export function mekoServer(meko, extra = {}) {
  return { ...extra, url: meko.url + '/mcp', ...(meko.token ? { headers: { Authorization: `Bearer ${meko.token}` } } : {}) };
}

const MEKO_TOOLS = ['context_search', 'memory_search', 'memory_add', 'conversation_create', 'conversation_add_message', 'artifact_get'];

/** Claude Code, headless. Usage comes from `--output-format json`. */
export function claudeAgent({ model = 'haiku', bin = findClaude() } = {}) {
  return {
    name: 'claude',
    label: `Claude Code (${model})`,
    async run({ cwd, prompt, meko }) {
      const cfg = join(cwd, '.git', 'ratchet-mcp.json'); // inside .git: never committed, never checked
      writeFileSync(cfg, JSON.stringify({ mcpServers: meko ? { meko: mekoServer(meko, { type: 'http' }) } : {} }));
      const allowed = ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'Bash(npm test:*)', 'Bash(node --test:*)', 'Bash(npm run test:*)', ...(meko ? MEKO_TOOLS.map((t) => `mcp__meko__${t}`) : [])];
      const r = await run(bin, ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--model', model, '--permission-mode', 'acceptEdits', '--allowedTools', allowed.join(','), '--mcp-config', cfg, '--strict-mcp-config'], { cwd });
      appendRunLog(cwd, 'claude', prompt, r);
      const j = parseClaudeStream(r.out);
      const u = j.usage || {};
      const mekoDown = meko && j.mcp.meko && j.mcp.meko !== 'connected';
      const ok = r.code === 0 && j.result !== undefined && !j.isError && !mekoDown;
      return {
        ok,
        stream: r.out,
        text: j.result ?? r.out.slice(-2000),
        ms: r.ms,
        usage: {
          input: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0),
          output: u.output_tokens || 0,
          costUsd: j.costUsd,
          turns: j.turns,
          tools: j.tools.length,
          mekoCalls: j.tools.filter((t) => t.startsWith('mcp__meko__')).map((t) => t.slice(11)),
        },
        err: ok ? '' : mekoDown ? `Meko MCP server ${j.mcp.meko}` : j.isError ? String(j.result || 'is_error') : r.err.slice(-1500),
      };
    },
  };
}

/** Kiro CLI, headless. Kiro reports credits, not tokens, in its stream-json events. */
export function kiroAgent({ model = 'claude-haiku-4.5', bin = findKiro() } = {}) {
  return {
    name: 'kiro',
    label: `Kiro CLI (${model})`,
    async run({ cwd, prompt, meko }) {
      const dir = join(cwd, '.kiro', 'settings');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'mcp.json'), JSON.stringify({ mcpServers: meko ? { meko: mekoServer(meko) } : {} }, null, 2));
      const r = await run(bin, ['chat', '--v3', '--no-interactive', '--trust-workspace', '--trust-all-tools', '--model', model, '--output-format', 'stream-json', prompt], { cwd });
      appendRunLog(cwd, 'kiro', prompt, r);
      const { text, credits, tools, toolNames } = parseKiroStream(r.out);
      return { ok: r.code === 0, stream: r.out, text: text.slice(-2000), ms: r.ms, usage: { credits, tools, mekoCalls: toolNames.filter((t) => t === 'tool_call' || /meko/i.test(t)).map((t) => (t === 'tool_call' ? 'mcp' : t.replace(/^.*meko[_:/-]+/i, ''))) }, err: r.code === 0 ? '' : r.err.slice(-1500) };
    },
  };
}

export function parseKiroStream(out) {
  let text = '';
  let credits = null;
  let tools = 0;
  const toolNames = [];
  for (const line of out.split('\n')) {
    let ev;
    try {
      ev = JSON.parse(line);
    } catch {
      continue;
    }
    const walk = (o) => {
      if (!o || typeof o !== 'object') return;
      if (o.content?.type === 'text' && typeof o.content.text === 'string') text += o.content.text;
      if (o.kind === 'session_usage' && Array.isArray(o.credits)) credits = o.credits.reduce((s, c) => s + (Number(c.usage) || 0), 0);
      // Kiro 3.5 lists each turn's tools here; an MCP call shows as the generic "tool_call".
      // promptTurnSummaries is cumulative, so the latest one replaces any earlier copy.
      if (Array.isArray(o.promptTurnSummaries)) toolNames.splice(0, Infinity, ...o.promptTurnSummaries.flatMap((t) => (Array.isArray(t.usedTools) ? t.usedTools.filter((x) => typeof x === 'string') : [])));
      if (o.kind === 'tool_use' || o.type === 'toolUse') {
        tools++;
        const name = o.name || o.tool_name || o.toolName || o.content?.name;
        if (typeof name === 'string') toolNames.push(name);
      }
      for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v);
    };
    walk(ev);
  }
  return { text, credits, tools: Math.max(tools, toolNames.length), toolNames };
}

/** Claude Code's stream-json: the init event (MCP server status), every tool call, the result. */
export function parseClaudeStream(out) {
  const j = { tools: [], mcp: {}, result: undefined, isError: false, usage: null, costUsd: null, turns: null };
  for (const line of out.split('\n')) {
    let ev;
    try {
      ev = JSON.parse(line);
    } catch {
      continue;
    }
    if (ev.type === 'system' && ev.subtype === 'init') for (const m of ev.mcp_servers || []) j.mcp[m.name] = m.status;
    if (ev.type === 'assistant') for (const c of ev.message?.content || []) if (c.type === 'tool_use') j.tools.push(c.name);
    if (ev.type === 'result') {
      j.result = ev.result ?? '';
      j.isError = !!ev.is_error;
      j.usage = ev.usage || null;
      j.costUsd = ev.total_cost_usd ?? null;
      j.turns = ev.num_turns ?? null;
    }
  }
  return j;
}
