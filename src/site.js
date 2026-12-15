// Builds the static demo page (site/index.html) from a benchmark result and the drift report.
// No framework: one HTML file with the data inlined, so GitHub Pages can serve it as is.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { join, basename } from 'node:path';

const SAMPLE = `import { send } from '../lib/send.js';
import { store } from '../lib/store.js';

export const routes = [
  { method: 'POST', path: '/expenses', handler: async ({ body }) => {
    const amount = parseFloat(body.amount);
    const expense = { id: 'exp_' + Date.now(), amount };
    store.expenses.push(expense);
    console.log('expense added', expense.id);
    return send(201, expense);
  } },
  { method: 'GET', path: '/expenses', handler: async () => send(200, { items: store.expenses }) },
];
`;

const CAPTIONS = {
  'meko-knowledge.png': 'One Meko datapack for the project: the standards, the team decision log, and the decision a person approved. Meko’s own web UI.',
  'meko-review.png': 'A blocked review: the decision trace names the rules that applied, the broken ones and where each came from.',
  'meko-kiro.png': 'Kiro CLI’s own turn about the fix, with its reasoning and plan.',
};

const HERO = 'meko-knowledge.png';
const figure = (p) => `<figure><a href="img/${basename(p)}"><img loading="lazy" src="img/${basename(p)}" alt="${esc(CAPTIONS[basename(p)] || '')}"></a><figcaption>${esc(CAPTIONS[basename(p)] || '')}</figcaption></figure>`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function buildSite({ report, drift, trace, outDir, rules = [], rulesSource, review = '', shots = [] }) {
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
<div class="scroll"><table><thead><tr><th>Task</th><th>Agent</th><th>Broken on first try (times, of ${a.totals.runs} runs)</th><th>Rework rounds</th><th>Agent calls to Meko</th></tr></thead><tbody>${a.tasks
    .map((t) => `<tr><td>${esc(t.task)} ${esc(t.title)}</td><td>${esc(t.agent)}</td><td>${Object.keys(t.broken).length ? Object.entries(t.broken).map(([r, c]) => `<span class="rule ${r.startsWith('D') ? 'dec' : ''}">${esc(r)}×${c}</span>`).join(' ') : '<span class="ok">clean</span>'}</td><td>${t.rework}</td><td>${t.mekoCalls}</td></tr>`)
    .join('')}</tbody></table></div>`;
  const driftRows = (drift?.rows || []).map((r) => `<tr><td>${esc(r.id)}</td><td>${esc(r.title)}</td>${drift.files.map((f) => `<td>${!r.in.includes(f) ? '<span class="miss">missing</span>' : r.conflicting ? '<span class="miss">differs</span>' : '✓'}</td>`).join('')}</tr>`).join('');
  const traceHtml = (trace?.steps || []).map((s) => `<li><div class="who">${esc(s.who)}</div><div class="what">${esc(s.what)}</div>${s.detail ? `<pre>${esc(s.detail)}</pre>` : ''}</li>`).join('');
  const rulesJson = JSON.stringify(rules).replace(/</g, '\\u003c');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ratchet: one memory for every coding agent</title><link rel="icon" href="data:,">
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
.flow{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}.step{border:1px solid var(--line);border-radius:10px;padding:12px;font-size:14px}.step b{display:block;margin-bottom:4px}
.tag{font-size:24px;font-weight:650;margin:0 0 10px}
.try{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:18px;align-items:start}
label{display:block;font-size:13px;color:var(--muted);margin-bottom:6px}label.chk{margin-top:8px;cursor:pointer}
textarea{width:100%;font:12.5px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink);background:color-mix(in srgb,var(--line) 35%,transparent);border:1px solid var(--line);border-radius:10px;padding:12px;resize:vertical;white-space:pre;overflow:auto}
textarea:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.verdict{font-weight:700;border:1px solid currentColor;border-radius:10px;padding:10px 14px;margin-top:19px}.verdict.good{color:var(--good)}.verdict.bad{color:var(--bad)}
.findings{list-style:none;padding:0;margin:10px 0;font-size:14px}.findings li{border-bottom:1px solid var(--line);padding:8px 0}.findings div{color:var(--muted);font-size:13px;overflow-wrap:anywhere}
.scroll{overflow-x:auto}
figure{margin:18px 0}figure img{width:100%;height:auto;border:1px solid var(--line);border-radius:10px;display:block}figcaption{color:var(--muted);font-size:13px;margin-top:6px}
details{border:1px solid var(--line);border-radius:10px;padding:10px 14px;margin:10px 0}summary{cursor:pointer;font-weight:600}
footer{margin-top:64px;color:var(--muted);font-size:13px}a{color:var(--accent)}
@media (max-width:700px){.flow{grid-template-columns:1fr 1fr}h1{font-size:30px}.try{grid-template-columns:minmax(0,1fr)}.verdict{margin-top:0}}
</style></head><body><main>
<h1>Ratchet</h1>
<p class="tag">Tell one coding agent. The others get it.</p>
<p class="lede">For teams that use more than one coding agent. A decision you give one agent is saved in <a href="https://mekodata.ai">Meko</a>, a person approves it, the other agents fetch it before they code, and a reviewer checks each change against it.</p>
<p class="links"><a href="https://youtu.be/liU05eMScI0">Demo video</a> · <a href="https://github.com/Khozhijon/ratchet">Code on GitHub</a> · <a href="slides.pdf">Slides (PDF)</a></p>
${shots.filter((p) => basename(p) === HERO).map(figure).join('')}

<h2>Try the reviewer</h2>
<p>This is the reviewer's own checking code running in your browser, with the demo team's rules. Edit the file and watch the verdict. Nothing is sent anywhere.</p>
<div class="try">
<div><label for="code">src/routes/expenses.js (a new file)</label><textarea id="code" spellcheck="false" rows="16"></textarea>
<label class="chk"><input type="checkbox" id="hastest"> the change also adds test/routes/expenses.test.js</label></div>
<div><div id="verdict" class="verdict" role="status" aria-live="polite"></div><ul id="findings" class="findings"></ul>
<p class="note">${esc(rulesSource || '')}</p></div>
</div>

<h2>One decision, followed through</h2>
<p>${esc(trace?.intro || '')}</p>
<ol class="trace">${traceHtml}</ol>

<h2>What the team's memory holds</h2>
<p>Both agents and the reviewer write to one Meko datapack. These are from the session above, in Meko's own web UI.</p>
${shots.filter((p) => basename(p) !== HERO).map(figure).join('')}
${trace?.decision ? `<details><summary>The team decision log entry, as Claude Code saved it</summary><pre>${esc(trace.decision)}</pre></details>` : ''}
${review ? `<details><summary>The blocked review report, as saved in Meko (an artifact)</summary><pre>${esc(review)}</pre></details>` : ''}

<h2>Does the other agent follow it? The benchmark</h2>
${legend}
<div class="tiles">
${tile(`Decisions told only to the other agent, broken on first try (of ${report.chances})`, 'crossAgentDecisionViolations')}
${tile('Rework rounds', 'reworkRounds')}
${tile('Tasks clean on the first try (of 18)', 'tasksCleanFirstTime', 'higher')}
${tile('Claude Code input tokens (M)', 'inputTokens', 'lower', (v) => (v / 1e6).toFixed(2))}
${tile('Kiro credits', 'credits')}
</div>
<p class="note">Three runs per set-up. The silo vs Ratchet 0.1 comparison was written down before it ran (nobody else timestamped it), and its answer was no. Ratchet 0.2 was designed after that result and run on the same tasks, so it is an exploratory follow-up. The benchmark script saved the decisions itself. The code has changed since these runs; they were not repeated. The runs are in the repo.</p>

<h3>And against one rules file shared in git?</h3>
<p>A later run on six new tasks, planned before it ran. On a single branch the shared file did at least as well: the other agent's decision was broken <b>0 of 14</b> times with the file and <b>1 of 12</b> with Ratchet, which also used about 2.5 times the Claude Code input tokens. (Ratchet's second run stopped at its last task when Kiro's free monthly limit ran out.)</p>
<p>So if you have one repository, one branch and someone who writes every decision into the file, use the file. Ratchet is for the rest: an agent on an older branch, a second repository, a decision that should wait for a person's approval, and a review that says which rule came from where. Those were shown, not measured.</p>

<h2>How it works</h2>
<div class="flow">
<div class="step"><b>1 · Codify</b><code>ratchet init</code> uploads standards and ADRs into one datapack and gives each agent a short pointer, not a copy.</div>
<div class="step"><b>2 · Learn once</b>A decision stated in one agent's session is saved with <code>memory_add</code>; reviews warn on it. A person approves it, <code>memory_promote</code> shares it, and the team decision log is rebuilt.</div>
<div class="step"><b>3 · Decisions first</b>Every agent fetches the decision log with one fixed <code>context_search</code>, then searches for the standards its files need.</div>
<div class="step"><b>4 · Review</b><code>ratchet review</code> reads every machine-checkable rule from the datapack (no ranking, no model), checks the diff, saves a decision trace and the report.</div>
<div class="step"><b>5 · Reviews teach</b>A blocked review saves one memory per broken rule. The decision log lists them, so the next agent reads what earlier work got wrong before it starts.</div>
<div class="step"><b>6 · People stay in charge</b><code>ratchet pending</code> shows which files a proposed check skips. <code>ratchet retire</code> switches a standard off with a line in git; no memory can.</div>
</div>

<h2>The problem: copied rules drift</h2>
<p>The demo team's Claude Code reads <code>CLAUDE.md</code>; its Kiro CLI reads an <code>AGENTS.md</code> copied in March. <code>ratchet drift</code>:</p>
<div class="scroll"><table><thead><tr><th>Rule</th><th></th>${(drift?.files || []).map((f) => `<th>${esc(f)}</th>`).join('')}</tr></thead><tbody>${driftRows}</tbody></table></div>

<h2>Before vs after, task by task</h2>
<p>Six features on <code>tiny-ledger</code>, alternating Claude Code and Kiro CLI. After T1, T2 and T3 the tech lead states a new decision to the agent that just worked: D1 list endpoints paginate, D2 deletes are soft, D3 route modules export <code>docs</code>. No file shows a decision yet and no prompt mentions one. The prompts, the models (${esc(report.models?.claude)} in Claude Code, ${esc(report.models?.kiro)} in Kiro CLI) are the same in every set-up. The scorer holds every rule and decision stated so far, never asks Meko, and its findings are what goes back for rework. In the rules-file set-up nothing carries a decision to the other agent.</p>
${arms.map(table).join('')}
<h3>Why 0.1 failed</h3><p>The agents called Meko, but the searches we can read (Claude Code’s) were generic. Meko returns the few chunks above its relevance cutoff, and for such queries those were always standards, never a decision added later. Ratchet 0.2 adds one fixed query for a decision log that Ratchet rebuilds in Meko on every approval.</p>

<footer>Ratchet is open source. Built for ContextCon: Remember Everything (Yugabyte, Challenge 1: One Memory, Every Coding Agent). Lead developer: Khozhijon, who directed an AI pair-programmer (Claude Code). Benchmark runs of ${esc(report.at)}.</footer>
</main>
<script type="module">
import { checkChange } from './rules.js';
const RULES = ${rulesJson};
const SAMPLE = ${JSON.stringify(SAMPLE)};
const code = document.getElementById('code'), hasTest = document.getElementById('hastest');
const verdict = document.getElementById('verdict'), list = document.getElementById('findings');
function run() {
  const content = code.value;
  const added = content.split('\\n').map((text, i) => ({ line: i + 1, text }));
  const found = checkChange(RULES, { files: [{ path: 'src/routes/expenses.js', added, isNew: true, content }], exists: () => hasTest.checked });
  verdict.textContent = found.length ? 'CHANGES REQUESTED: ' + found.length + ' rule' + (found.length > 1 ? 's' : '') + ' broken' : 'APPROVED';
  verdict.className = 'verdict ' + (found.length ? 'bad' : 'good');
  list.replaceChildren(...found.map((v) => {
    const li = document.createElement('li'), b = document.createElement('b'), d = document.createElement('div');
    b.textContent = v.rule + ' ' + v.title + (v.line ? ' (line ' + v.line + ')' : '');
    d.textContent = v.message + ' · from ' + (v.source.id || '');
    li.append(b, d);
    return li;
  }));
}
code.value = SAMPLE;
code.addEventListener('input', run);
hasTest.addEventListener('change', run);
run();
</script></body></html>`;
  writeFileSync(join(outDir, 'index.html'), html);
  if (shots.length) mkdirSync(join(outDir, 'img'), { recursive: true });
  for (const p of shots) copyFileSync(p, join(outDir, 'img', basename(p)));
  copyFileSync(new URL('./rules.js', import.meta.url), join(outDir, 'rules.js'));
  writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  return join(outDir, 'index.html');
}

const fmt = (v) => (v === null || v === undefined ? '—' : typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v));

export function loadJson(p) {
  return JSON.parse(readFileSync(p, 'utf8'));
}
