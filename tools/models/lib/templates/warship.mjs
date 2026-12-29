// 軍艦樣板：船殼由 Blender 的 ship_hull.py 做（外飄、球鼻、裝甲帶…寫在 params.json 的 hull），上層構造照方塊清單。要有 MODELS_PYTHON。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runBlender } from '../blender.mjs';
import { shapes, soup } from '../geom.mjs';
import { writeJson } from '../util.mjs';
const LOOK = { hull: ['hull', 'steel-hull'], deck: ['deck', 'wood-deck'], deckS: ['deck', 'steel-deck'], steel: ['paint', 'steel-hull'] };
export function body(P, { level }) {
  if (!P.stations || P.stations.length < 3) throw new Error('船至少要 3 個站位'); if (!P.hull) throw new Error('用 warship 樣板要在 params.json 寫 hull（至少 camber）');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warship-'));
  try {
    writeJson(path.join(dir, 'params.json'), P); const out = path.join(dir, 'body.json'); runBlender([new URL('../warship.py', import.meta.url).pathname, dir, out, level >= 5 ? 'body-close' : 'body'], out);
    const hull = Object.entries(JSON.parse(fs.readFileSync(out, 'utf8'))).map(([m, p]) => { const [kind, lib] = LOOK[m]; return { ...soup(kind, m === 'deck' ? P.dims.deckLib || lib : lib), p }; });
    return { hull, super: [...shapes(P.blocks || []).values()] };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
