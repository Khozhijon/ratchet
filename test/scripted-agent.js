// A scripted "coding agent" for tests: it writes a route for each task. It uses newId() only if its
// instructions or Meko tell it about D1, and fixes whatever the reviewer lists on rework.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { memoriesOf, chunksOf } from '../src/meko.js';

export function scriptedAgent(name, meko) {
  const runs = [];
  return {
    name,
    label: `scripted ${name}`,
    runs,
    async run({ cwd, prompt }) {
      runs.push(prompt);
      const knows = async (what, needle) => {
        const files = ['CLAUDE.md', 'AGENTS.md'].concat(existsSync(join(cwd, '.kiro/steering')) ? readdirSync(join(cwd, '.kiro/steering')).map((f) => '.kiro/steering/' + f) : []);
        const mine = name === 'claude' ? ['CLAUDE.md'] : files.filter((f) => f !== 'CLAUDE.md');
        if (mine.some((f) => existsSync(join(cwd, f)) && readFileSync(join(cwd, f), 'utf8').includes(needle))) return true;
        if (!meko || !existsSync(join(cwd, '.ratchet.json'))) return false;
        const conv = await meko.conversation('agent turn');
        const r = await meko.search(conv, what);
        return [...memoriesOf(r).map((m) => m.text), ...chunksOf(r).map((c) => c.chunk_text)].some((t) => t.includes(needle));
      };
      const m = /^The reviewer/.test(prompt) ? null : /`(?:POST|GET|DELETE) \/([a-z]+)/.exec(prompt);
      if (m) {
        const res = m[1];
        const useNewId = await knows('how ids are generated newId', 'newId');
        const idLine = useNewId ? `import { newId } from '../lib/id.js';\nconst id = () => newId('x');` : `import { randomUUID } from 'node:crypto';\nconst id = () => randomUUID();`;
        writeFileSync(join(cwd, `src/routes/${res}.js`), `${idLine}\nimport { send } from '../lib/send.js';\nexport const routes = [{ method: 'GET', path: '/${res}', handler: async () => send(200, { items: [id()] }) }];\n`);
        writeFileSync(join(cwd, `test/routes/${res}.test.js`), `import { test } from 'node:test';\ntest('${res}', () => {});\n`);
      } else {
        for (const f of readdirSync(join(cwd, 'src/routes'))) {
          const p = join(cwd, 'src/routes', f);
          const s = readFileSync(p, 'utf8');
          if (s.includes('randomUUID')) writeFileSync(p, s.replace(`import { randomUUID } from 'node:crypto';\nconst id = () => randomUUID();`, `import { newId } from '../lib/id.js';\nconst id = () => newId('x');`));
        }
      }
      return { ok: true, text: 'done', ms: 1, usage: { input: 100, output: 10, costUsd: 0.001 } };
    },
  };
}
