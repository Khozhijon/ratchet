// Team rules with a machine check. A rule lives as plain text wherever Meko keeps it (a knowledge
// file chunk, a memory, a promoted memory), with one line a program can read:
//   ratchet-check: {"id":"R2","title":"...","files":"src/**/*.js","forbid":"console\\.log\\("}
// The same line survives chunking, promotion and Meko Cloud, so no side store is needed.

const CHECK_LINE = /ratchet-check:\s*(\{.*\})\s*$/gm;

/** Every rule a piece of text carries. Bad JSON is skipped, not fatal. */
export function rulesInText(text, source = {}) {
  const out = [];
  if (!text) return out;
  for (const m of String(text).matchAll(CHECK_LINE)) {
    try {
      const spec = JSON.parse(m[1]);
      if (spec && typeof spec.id === 'string') out.push({ ...spec, source });
    } catch {
      /* a line a person mistyped: the rule still reads as text to agents */
    }
  }
  return out;
}

/** The line to append to a rule's text. */
export function checkLine(spec) {
  return `ratchet-check: ${JSON.stringify(spec)}`;
}

/** A small glob: `**` any folders, `*` within a name, `?` one character, `{a,b}` either. */
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') {
          i++;
          re += '(?:.*/)?';
        } else re += '.*';
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if (c === '{') {
      const end = glob.indexOf('}', i);
      re += '(?:' + glob.slice(i + 1, end).split(',').map(escape).join('|') + ')';
      i = end;
    } else re += escape(c);
  }
  return new RegExp('^' + re + '$');
}
const escape = (s) => s.replace(/[.+^${}()|[\]\\]/g, '\\$&');

const matches = (globs, path) => [].concat(globs || []).some((g) => globToRegExp(g).test(path));

/**
 * Check a change against rules.
 * @param {Array} rules rules from rulesInText
 * @param {{files: Array<{path:string, added:Array<{line:number,text:string}>, isNew:boolean, content:string|null}>, exists:(p:string)=>boolean}} change
 * @returns {Array<{rule:string,title:string,path:string,line:number|null,message:string,source:object}>}
 */
export function checkChange(rules, change) {
  const violations = [];
  for (const rule of dedupeRules(rules)) {
    for (const f of change.files) {
      if (!f.content && !f.added.length) continue; // deleted
      if (!matches(rule.files || '**', f.path) || matches(rule.exclude, f.path)) continue;
      if (rule.when && !(f.content != null && new RegExp(rule.when, 'm').test(f.content))) continue;
      const v = (line, message) =>
        violations.push({ rule: rule.id, title: rule.title || '', path: f.path, line, message, source: rule.source || {} });
      if (rule.forbid) {
        // One violation per rule and file, citing every line, so counts mean "rules broken".
        const re = new RegExp(rule.forbid);
        const lines = f.added.filter((a) => re.test(a.text)).map((a) => a.line);
        if (lines.length) {
          v(lines[0], rule.message || `matches forbidden pattern /${rule.forbid}/` + (lines.length > 1 ? ` (lines ${lines.join(', ')})` : ''));
        }
      }
      if (rule.require && f.content != null && (f.isNew || f.added.length)) {
        if (!new RegExp(rule.require, 'm').test(f.content)) v(null, rule.message || `must contain /${rule.require}/`);
      }
      if (rule.name && f.isNew) {
        const base = f.path.split('/').pop();
        if (!new RegExp(rule.name).test(base)) v(null, rule.message || `file name must match /${rule.name}/`);
      }
      if (rule.sibling && f.isNew) {
        const want = siblingPath(rule.sibling, f.path);
        if (want && !change.exists(want)) v(null, rule.message || `needs ${want}`);
      }
    }
  }
  return violations;
}

/** `test/routes/{name}.test.js` for src/routes/members.js is test/routes/members.test.js. */
export function siblingPath(pattern, path) {
  const base = path.split('/').pop();
  const name = base.replace(/\.[^.]+$/, '');
  return pattern.replaceAll('{name}', name).replaceAll('{base}', base);
}

/** The newest spec of each id wins (a decision can tighten a rule). */
export function dedupeRules(rules) {
  const byId = new Map();
  for (const r of rules) byId.set(r.id, r);
  return [...byId.values()];
}

/** Parse `git diff --unified=0` output into files with their added lines. */
export function parseDiff(diffText) {
  const files = [];
  let cur = null;
  let lineNo = 0;
  for (const raw of diffText.split('\n')) {
    if (raw.startsWith('diff --git ')) {
      cur = { path: '', added: [], isNew: false, deleted: false };
      files.push(cur);
    } else if (!cur) continue;
    else if (raw.startsWith('new file mode')) cur.isNew = true;
    else if (raw.startsWith('deleted file mode')) cur.deleted = true;
    else if (raw.startsWith('+++ ')) {
      const p = raw.slice(4).trim();
      cur.path = p === '/dev/null' ? cur.path : p.replace(/^b\//, '');
    } else if (raw.startsWith('--- ')) {
      const p = raw.slice(4).trim();
      if (p !== '/dev/null') cur.path ||= p.replace(/^a\//, '');
    } else if (raw.startsWith('@@')) {
      const m = /\+(\d+)/.exec(raw);
      lineNo = m ? Number(m[1]) : 0;
    } else if (raw.startsWith('+')) {
      cur.added.push({ line: lineNo++, text: raw.slice(1) });
    }
  }
  return files.filter((f) => f.path && !f.deleted);
}
