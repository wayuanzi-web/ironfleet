// 零件的網格從哪裡來：方塊清單（shapes），或 Blender 做的（recipe，程式在 lib/parts/*.py）。用零件的都從這裡拿。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runBlender } from './blender.mjs';
import { shapes } from './geom.mjs';
import { canon, sha, walk } from './util.mjs';

const HERE = new URL('.', import.meta.url).pathname;
// Blender 程式裡的顏色 → 管線的材質 [種類, 共用材質]。零件、上層構造、船殼共用這一份。人員與帆布類都用帆布；深淺兩種灰用兩種漆面分開
const glass = ['glass', 'glass']; const paint = ['paint', 'paint-matte']; const LOOK = { hull: ['hull', 'steel-hull'], deck: ['deck', 'wood-deck'], deckS: ['deck', 'steel-deck'], deckwood: ['deck', 'wood-deck'], glassW: glass, lensB: glass, glassLamp: glass, refl: ['metal', 'metal-bare'], gold: ['metal', 'metal-bare'], brassW: ['metal', 'metal-bare'], mastB: ['metal', 'metal-bare'], white: paint, red: paint, green: paint, dialW: paint, winIn: paint, winCe: paint, winFl: paint, winFr: paint, steel: ['paint', 'steel-hull'], steel2: ['paint', 'paint-matte'], dark: ['metal', 'metal-bare'], lens: glass, glass, canvas: ['canvas', 'canvas'], canvasB: ['canvas', 'canvas'], hammock: ['canvas', 'canvas'], rope: ['canvas', 'canvas'], sand: ['canvas', 'canvas'], crew: ['canvas', 'canvas'], crewH: ['canvas', 'canvas'], skin: ['canvas', 'canvas'], plane: paint, chain: ['metal', 'metal-bare'], anchor: ['metal', 'metal-bare'] };
export const RECIPE_LIBS = ['steel-hull', 'paint-matte', 'metal-bare', 'glass', 'canvas'];
const add = (to, from) => { for (let i = 0; i < from.length; i++) to.push(from[i]); };
export function soups(byColor, over = {}) { const m = new Map(); for (const [c, p] of Object.entries(byColor)) { if (!LOOK[c]) throw new Error(`建模程式用了顏色 ${c}，recipe.mjs 的 LOOK 沒有寫它是什麼材質`); const [kind, lib] = over[c] || LOOK[c]; const k = `${kind}|${lib}`; if (!m.has(k)) m.set(k, { kind, lib, p: [] }); add(m.get(k).p, p); } return [...m.values()]; }

// 同一份做法只跑一次 Blender：記在暫存區，做法或程式改了就重做
const code = () => sha(['part.py', 'session.py', 'geom.py', 'materials.py', 'parts'].flatMap((n) => (n.endsWith('.py') ? [path.join(HERE, n)] : walk(path.join(HERE, n)).filter((f) => f.endsWith('.py')))).map((f) => fs.readFileSync(f, 'utf8')).join('\0'));
function run(recipe, close) {
  const dir = path.join(os.tmpdir(), 'models-parts'); fs.mkdirSync(dir, { recursive: true }); const file = path.join(dir, `${sha(canon([code(), recipe]), 20)}-${close ? 'close' : 'game'}.json`);
  if (!fs.existsSync(file)) { const tmp = fs.mkdtempSync(path.join(dir, 'run-')); try { fs.writeFileSync(path.join(tmp, 'params.json'), JSON.stringify({ recipe })); const out = path.join(tmp, 'out.json'); runBlender([path.join(HERE, 'part.py'), tmp, out, close ? 'part-close' : 'part'], out); fs.renameSync(out, file); } finally { fs.rmSync(tmp, { recursive: true, force: true }); } }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
// params.json 寫的砲位要和做出來的對得上：樞紐一樣、砲口旁邊真的有東西
export function gunErrors(p, made) {
  const bad = []; const guns = p.guns || []; const all = [made.body, ...made.guns.map((g) => g.mesh)].map((m) => Object.values(m).flat());
  if (made.guns.length && made.guns.length !== guns.length) bad.push(`做出 ${made.guns.length} 根砲管，params.json 寫 ${guns.length} 根`);
  guns.forEach((g, i) => {
    const m = made.guns[i]; if (m && m.at.some((x, k) => Math.abs(x - g.at[k]) > 0.002)) bad.push(`第 ${i + 1} 根砲管的樞紐做在 ${m.at}，params.json 寫 ${g.at}`);
    const pts = m ? all[i + 1] : all[0]; const at = m ? g.muzzle : g.at.map((x, k) => x + g.muzzle[k]); let near = Infinity; for (let j = 0; j < pts.length; j += 3) near = Math.min(near, Math.hypot(pts[j] - at[0], pts[j + 1] - at[1], pts[j + 2] - at[2])); if (near > 0.3) bad.push(`第 ${i + 1} 根砲管的砲口寫在 ${at.map((x) => +x.toFixed(2))}，離做出來的砲管 ${near.toFixed(2)} 公尺`);
  }); return bad;
}
// 一個零件的網格：{ body: 湯清單, guns: [湯清單] }。close＝近景那一份；lod＝只留到這一層（只有方塊清單分層）
export function partMesh(p, { close = false, lod = 0 } = {}) {
  if (!p.recipe) { const of = (l) => [...shapes((l || []).filter((s) => (s.lod ?? 2) >= lod)).values()]; return { body: of(p.shapes), guns: (p.guns || []).map((g) => of(g.shapes)) }; }
  const { look = {}, ...recipe } = p.recipe; const over = Object.fromEntries(Object.entries(look).map(([c, lib]) => [c, [LOOK[c]?.[0] || 'paint', lib]])); // look：這個零件的某一種顏色換用別的共用材質
  const made = run(recipe, close); const bad = gunErrors(p, made); if (bad.length) throw new Error(bad.join('\n')); return { body: soups(made.body, over), guns: (p.guns || []).map((_, i) => soups(made.guns[i]?.mesh || {}, over)) };
}
