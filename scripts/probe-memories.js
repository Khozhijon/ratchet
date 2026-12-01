// node scripts/probe-memories.js <datapack-id> [agent-id]
// What memory_get_all shows a given agent: are promoted decisions still listed, and across agents?
import { Meko } from '../src/meko.js';
const [dp, agent = 'kiro:probe'] = process.argv.slice(2);
const meko = new Meko({ datapackId: dp, agentId: agent });
const conv = await meko.conversation('memory probe', { kind: 'probe' });
const r = await meko.call('memory_get_all', { conversation_id: conv });
const ms = r.memories || r.results || [];
console.log(`${agent}: ${ms.length} memories; keys ${Object.keys(r)}`);
for (const m of ms) console.log(' ', m.agent_id, '|', String(m.data ?? m.memory ?? m.text).slice(0, 90));
