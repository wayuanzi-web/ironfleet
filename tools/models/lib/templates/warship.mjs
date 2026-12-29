// 軍艦樣板：船殼與上層構造都由 Blender 做（ship_hull.py、ship_super.py、bridge_*.py）；params.json 的 hull、super 與 blocks 裡的 deckhouse 交給它，其他方塊照平常畫。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runBlender } from '../blender.mjs';
import { shapes } from '../geom.mjs';
import { soups } from '../recipe.mjs';
import { writeJson } from '../util.mjs';
export function body(P, { level }) {
  if (!P.stations || P.stations.length < 3) throw new Error('船至少要 3 個站位'); if (!P.hull) throw new Error('用 warship 樣板要在 params.json 寫 hull（至少 camber）');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warship-'));
  try {
    writeJson(path.join(dir, 'params.json'), P); const out = path.join(dir, 'body.json'); runBlender([new URL('../warship.py', import.meta.url).pathname, dir, out, level >= 5 ? 'body-close' : 'body'], out);
    const made = JSON.parse(fs.readFileSync(out, 'utf8'));
    const all = { hull: soups(made.hull, P.dims.deckLib ? { deck: ['deck', P.dims.deckLib] } : {}), super: [...soups(made.super), ...shapes((P.blocks || []).filter((b) => b.shape !== 'deckhouse')).values()], ...(Object.keys(made.fine).length && { fine: soups(made.fine) }) };
    return Object.defineProperty(all, 'wires', { value: made.wires }); // 線纜不是網格，另外交
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
