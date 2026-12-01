// node scripts/probe-promoted.js <datapack-id>: the shape of GET /promoted-memories (read-only)
import { Meko } from '../src/meko.js';
const dp = process.argv[2];
const r = await new Meko({ datapackId: dp }).rest(`/promoted-memories?datapack_id=${dp}`);
console.log(JSON.stringify(r, null, 1).slice(0, 1500));
