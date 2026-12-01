// Builds the static demo page (site/index.html) from a benchmark result and the drift report.
// No framework: one HTML file with the data inlined, so GitHub Pages can serve it as is.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function buildSite({ report, drift, trace, outDir }) {
  mkdirSync(outDir, { recursive: true });
  const arms = report.arms;
  const best = (k, better = 'lower') => {
    const vals = arms.map((a) => a.totals[k]).filter((v) => v != null);
    return better === 'lower' ? Math.min(...vals) : Math.max(...vals);
  };
  const tile = (label, k, better = 'lower', f = fmt) => `<div class="tile"><div class="label">${esc(label)}</div><div class="nums">${arms
    .map((a) => `<span class="arm ${a.totals[k] === best(k, better) ? 'good' : ''}" title="${esc(a.label)}">${f(a.totals[k])}</span>`)
    .join('<span class="arrow">·</span>')}</div></div>`;
  const legend = `<p class="legend">${arms.map((a, i) => `<span class="key">${i + 1}</span> ${esc(a.label)}`).join(' &nbsp; ')}</p>`;
  const table = (a) => `<h3>${esc(a.label)}</h3><p class="note">${esc(a.note)}</p>
<table><thead><tr><th>Task</th><th>Agent</th><th>Broken on first try (times, of ${a.totals.runs} runs)</th><th>Rework rounds</th><th>Agent calls to Meko</th></tr></thead><tbody>${a.tasks
    .map((t) => `<tr><td>${esc(t.task)} ${esc(t.title)}</td><td>${esc(t.agent)}</td><td>${Object.keys(t.broken).length ? Object.entries(t.broken).map(([r, c]) => `<span class="rule ${r.startsWith('D') ? 'dec' : ''}">${esc(r)}×${c}</span>`).join(' ') : '<span class="ok">clean</span>'}</td><td>${t.rework}</td><td>${t.mekoCalls}</td></tr>`)
    .join('')}</tbody></table>`;
  const driftRows = (drift?.rows || []).map((r) => `<tr><td>${esc(r.id)}</td><td>${esc(r.title)}</td>${drift.files.map((f) => `<td>${r.in.includes(f) ? '✓' : '<span class="miss">missing</span>'}</td>`).join('')}</tr>`).join('');
  const traceHtml = (trace || []).map((s) => `<li><div class="who">${esc(s.who)}</div><div class="what">${esc(s.what)}</div>${s.detail ? `<pre>${esc(s.detail)}</pre>` : ''}</li>`).join('');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ratchet: one memory for every coding agent</title>
<style>
:root{--ink:#16181d;--muted:#5d6470;--line:#e3e6ea;--bg:#fbfbfa;--accent:#1f5fd1;--good:#13795b;--bad:#b4232a;--dec:#7a3fb8}
@media (prefers-color-scheme:dark){:root{--ink:#e9ebee;--muted:#9aa3ad;--line:#2c3138;--bg:#121418;--accent:#79aeff;--good:#4cc59a;--bad:#ff7b72;--dec:#c59cff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:980px;margin:0 auto;padding:48px 24px 80px}h1{font-size:40px;line-height:1.1;margin:0 0 8px;letter-spacing:-.02em}
h2{font-size:22px;margin:56px 0 12px}h3{font-size:16px;margin:28px 0 8px;color:var(--muted);font-weight:600}
.lede{font-size:19px;color:var(--muted);max-width:720px}.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:24px 0}
.tile{border:1px solid var(--line);border-radius:10px;padding:14px 16px}.label{color:var(--muted);font-size:13px}.nums{font-size:28px;font-variant-numeric:tabular-nums;margin-top:4px}
.arm{color:var(--muted)}.arm.good{color:var(--good);font-weight:650}.arrow{color:var(--line);margin:0 8px;font-size:20px}.legend{color:var(--muted);font-size:14px}.key{display:inline-block;width:18px;height:18px;border-radius:50%;border:1px solid var(--line);text-align:center;font-size:12px;line-height:17px}.note{color:var(--muted);font-size:14px}
table{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--muted);font-weight:600}
.rule{display:inline-block;padding:1px 7px;border-radius:999px;border:1px solid var(--bad);color:var(--bad);font-size:12px;margin:1px}.rule.dec{border-color:var(--dec);color:var(--dec)}.ok{color:var(--good)}.miss{color:var(--bad)}
ol.trace{list-style:none;padding:0;margin:0;border-left:2px solid var(--line)}ol.trace li{padding:10px 0 10px 18px;position:relative}ol.trace li:before{content:"";position:absolute;left:-6px;top:16px;width:10px;height:10px;border-radius:50%;background:var(--accent)}
.who{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}pre{background:color-mix(in srgb,var(--line) 45%,transparent);padding:10px 12px;border-radius:8px;overflow:auto;font-size:12.5px;white-space:pre-wrap}
.flow{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0}.step{border:1px solid var(--line);border-radius:10px;padding:12px;font-size:14px}.step b{display:block;margin-bottom:4px}
footer{margin-top:64px;color:var(--muted);font-size:13px}a{color:var(--accent)}
@media (max-width:700px){.flow{grid-template-columns:1fr 1fr}h1{font-size:30px}}
</style></head><body><main>
<h1>Ratchet</h1>
<p class="lede">Teach a standard once and every coding agent follows it. Ratchet keeps a team's coding standards, architecture decisions and the decisions it makes along the way in one <a href="https://mekodata.ai">Meko</a> datapack that Claude Code and Kiro CLI both read and write, and a review agent checks every change against that same memory.</p>
<p class="links"><a href="https://youtu.be/oAXMIeMp9kg">Demo video (3:19)</a> · <a href="https://github.com/Khozhijon/ratchet">Code on GitHub</a> · <a href="slides.pdf">Slides (PDF)</a></p>

${legend}
<div class="tiles">
${tile(`Decisions told only to the other agent, broken on first try (of ${report.chances})`, 'crossAgentDecisionViolations')}
${tile('Rework rounds', 'reworkRounds')}
${tile('Tasks clean on the first try (of 18)', 'tasksCleanFirstTime', 'higher')}
${tile('Claude Code input tokens (M)', 'inputTokens', 'lower', (v) => (v / 1e6).toFixed(2))}
${tile('Kiro credits', 'credits')}
</div>
<p class="note">Three runs per set-up. The silo vs Ratchet 0.1 comparison was pre-registered, and its answer was no. Ratchet 0.2 was designed after that result and run on the same tasks, so it is an exploratory follow-up. Every run is in the repo.</p>

<h2>How it works</h2>
<div class="flow">
<div class="step"><b>1 · Codify</b><code>ratchet init</code> uploads standards and ADRs into one datapack and gives each agent a short pointer, not a copy.</div>
<div class="step"><b>2 · Learn once</b>A decision stated in one agent's session is saved with <code>memory_add</code>. A person approves it, <code>memory_promote</code> shares it, and the team decision log is rebuilt.</div>
<div class="step"><b>3 · Decisions first</b>Every agent fetches the decision log with one fixed <code>context_search</code>, then searches for the standards its files need.</div>
<div class="step"><b>4 · Review</b><code>ratchet review</code> checks the diff against the datapack, saves a decision trace and the report as an artifact.</div>
</div>

<h2>The problem: copied rules drift</h2>
<p>The demo team's Claude Code reads <code>CLAUDE.md</code>; its Kiro CLI reads an <code>AGENTS.md</code> copied in March. <code>ratchet drift</code>:</p>
<table><thead><tr><th>Rule</th><th></th>${(drift?.files || []).map((f) => `<th>${esc(f)}</th>`).join('')}</tr></thead><tbody>${driftRows}</tbody></table>

<h2>Before vs after, task by task</h2>
<p>Six features on <code>tiny-ledger</code>, alternating Claude Code and Kiro CLI. After T1, T2 and T3 the tech lead states a new decision to the agent that just worked: D1 list endpoints paginate, D2 deletes are soft, D3 route modules export <code>docs</code>. No file shows a decision yet and no prompt mentions one. The prompts, the models (${esc(report.models?.claude)} in Claude Code, ${esc(report.models?.kiro)} in Kiro CLI) and the reviewer are the same in every set-up. The scorer holds every rule and decision stated so far and never asks Meko.</p>
${arms.map(table).join('')}
<h3>Why 0.1 failed</h3><p>The agents searched Meko, but with generic queries. Meko returns the few chunks above its relevance cutoff, and for such queries those were always standards, never a decision added later. Ratchet 0.2 adds one fixed query for a decision log that Meko rebuilds on every approval.</p>

<h2>One decision, traced</h2>
<ol class="trace">${traceHtml}</ol>

<footer>Ratchet is open source. Built for ContextCon: Remember Everything (Yugabyte, Challenge 1: One Memory, Every Coding Agent). Lead developer: Khozhijon. Benchmark runs of ${esc(report.at)}.</footer>
</main></body></html>`;
  writeFileSync(join(outDir, 'index.html'), html);
  writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  return join(outDir, 'index.html');
}

const fmt = (v) => (v === null || v === undefined ? '—' : typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v));

export function loadJson(p) {
  return JSON.parse(readFileSync(p, 'utf8'));
}
