// 現代航空彈藥：外形全部重做（原檔只留檔名與零件代號），每一種三層遠近，另加導軌與複掛架。
// 一種彈三個零件：part_〈代號〉 近、part_〈代號〉-mid 中、part_〈代號〉-far 遠；原點都在全長的正中央、彈軸上，機頭朝 −Z。
// LOD0 是一排陳列（展示頁、量尺寸用），和零件用同一份網格，不另外帶一份。
import { find, roots } from '../lib/doc.mjs';
import { mesh, paints, Part, shift } from './plane/kit.mjs';
import { RACKS, WEAPONS } from './ord/form.mjs';
import { COLORS, coords, texture } from './ord/paint.mjs';

export const STEP = 0.95; export const TIERS = ['', '-mid', '-far'];
// 全部零件的三角形：{ 代號: [近, 中, 遠] }，每一層 { paint, metal, glass }。近的分三種材質，中、遠全部併進漆色那一張
export function build() {
  const out = {}; const all = (g) => [...g.paint, ...(g.metal || []), ...(g.glass || [])];
  for (const [id, w] of Object.entries(WEAPONS)) { const C = coords(id); out[id] = [0, 1, 2].map((q) => { const g = w.make(q, C); const back = (l = []) => shift(l, [0, 0, -w.L / 2]); return q ? { paint: back(all(g)) } : { paint: back(g.paint), metal: back(g.metal), glass: back(g.glass) }; }); }
  for (const [id, r] of Object.entries(RACKS)) { const C = coords(r.fit.split(' ')[0]); out[id] = [0, 1, 2].map((q) => { const g = r.make(q, C); return q ? { paint: all(g) } : g; }); } return out;
}
// 陳列的位置：彈一排、掛架一排在後面
export function places() { const at = {}; const row = (ids, z) => ids.forEach((id, i) => { at[id] = [(i - (ids.length - 1) / 2) * STEP, 0, z]; }); const ids = Object.keys(WEAPONS); row(ids.filter((n) => n !== 'agm154-open'), 0); row(Object.keys(RACKS), 4.6); at['agm154-open'] = [0, 0, -4.6]; return at; }

export default async function (d) {
  const root = find(d, 'LOD0'); const scene = d.getRoot().listScenes()[0]; const old = { mat: d.getRoot().listMaterials(), tex: d.getRoot().listTextures(), mesh: d.getRoot().listMeshes() };
  for (const n of [...root.listChildren()]) n.dispose(); for (const n of roots(d)) if (n !== root) n.dispose(); root.setExtras({}); for (const l of [old.mesh, old.mat, old.tex]) for (const x of l) x.dispose();
  const paint = d.createMaterial('paint').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.62).setMetallicFactor(0).setExtras({ lib: 'paint-matte' }).setBaseColorTexture(d.createTexture('ord-modern-paint').setImage(await texture()).setMimeType('image/webp')); paint.getBaseColorTextureInfo().setTexCoord(1);
  const make = paints(d); const M = { paint, metal: make('metal', 'metal-bare', [104, 107, 110], { rough: 0.45, metal: 0.7 }), glass: make('glass', null, COLORS.lens, { rough: 0.05, metal: 0.1, alpha: 0.72 }) };
  const P = build(); const at = places(); const parts = (g) => { const p = new Part(); for (const k of ['paint', 'metal', 'glass']) if (g[k]?.length) p.put(M[k], g[k]); return p; };
  for (const [id, tiers] of Object.entries(P)) { const w = WEAPONS[id]; const r = RACKS[id]; const info = w ? { lengthM: w.L, radiusM: w.R, kg: w.kg, tail: [0, 0, w.L / 2], hang: w.hang.map((s) => [0, w.R, Number((s - w.L / 2).toFixed(3))]) } : { fit: r.fit.split(' '), spots: r.spots.map(([x, y]) => [x, y, 0]) };
    tiers.forEach((g, q) => { const name = `part_${id}${TIERS[q]}`; const m = mesh(d, name, parts(g)); if (!q) root.addChild(d.createNode(`${id}_m`).setMesh(m).setTranslation(at[id])); scene.addChild(d.createNode(name).setMesh(m).setExtras({ part: `${id}${TIERS[q]}`, ...(q ? {} : info) })); }); }
  for (const q of [1, 2]) { const row = new Part(); for (const [id, tiers] of Object.entries(P)) row.put(paint, shift(tiers[q].paint, at[id])); scene.addChild(d.createNode(`LOD${q}`).setMesh(mesh(d, `LOD${q}`, row))); }
}
