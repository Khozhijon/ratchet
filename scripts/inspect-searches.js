// node scripts/inspect-searches.js <datapack-id> [out.json]
// Dumps every conversation in a datapack with its turns and the Meko calls behind them, so you can
// see what each agent searched for and what came back. Read-only.
import { writeFileSync } from 'node:fs';
import { Meko } from '../src/meko.js';

const [dp, out = 'results/searches.json'] = process.argv.slice(2);
const meko = new Meko({ datapackId: dp });
const list = await meko.rest(`/datapacks/${dp}/conversations?limit=200`);
const convs = list.data?.conversations || list.data?.items || list.conversations || list.items || [];
const dump = [];
for (const c of convs) {
  const full = await meko.rest(`/datapacks/${dp}/conversations/${c.id}`);
  dump.push(full.data?.conversation || full);
}
writeFileSync(out, JSON.stringify({ datapack: dp, listKeys: Object.keys(list.data || list), conversations: dump }, null, 2));
console.log(`${dump.length} conversations -> ${out}`);
