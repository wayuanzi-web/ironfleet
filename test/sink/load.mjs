// 舞台要的資料：船體檔、沉沒檔，有下載過模型產物（out/assets）就一起帶上；沒有就用方塊。
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { generic } from '../../engine/ship/flood/generic.js';
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const json = f => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
/** 船名 → 資料夾 */
export const SHIPS = { 大和: 'yamato-1945', 翔鶴: 'shokaku-1944-06', 陽炎: 'kagero-1945' };
export function ships({ models = true } = {}) {
  const dir = join(ROOT, 'out/assets/index'), rows = models && existsSync(dir) ? Object.fromEntries(readdirSync(dir).map(f => { const j = json(`out/assets/index/${f}`); return [j.id, j]; })) : {}, out = {};
  for (const [name, id] of Object.entries(SHIPS)) { const hull = json(`packs/pacific/units/${id}/hull.json`), sink = json(`packs/pacific/units/${id}/sink.json`), meta = `packs/pacific/models/sea/${id}/meta.json`, flags = existsSync(join(ROOT, meta)) ? json(meta).flags : undefined, s = hull.size; out[id] = { name, hull, sink, row: rows[id] ? { flags, ...rows[id] } : null, size: s.hi.map((v, i) => v - s.lo[i]) }; }
  out.freighter = { name: '貨船（沒有專屬資料）', hull: null, sink: generic({ id: 'freighter', lengthM: 128, beamM: 17.5, draftM: 6.5, massT: 9800, type: 'cargo' }), row: null, size: [17, 26, 128] };
  out.nothing = { name: '什麼資料都沒有', hull: null, sink: null, row: null, size: [12, 18, 90] }; return out;
}
