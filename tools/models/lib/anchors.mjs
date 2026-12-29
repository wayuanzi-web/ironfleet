// 接點（zone_、muzzle_、station_、fire_…）加進節點樹。自己做的（params.json）和匯入的（patch.json）用同一種寫法。
import { r } from './util.mjs';
import { find } from './doc.mjs';
import { meshOf } from './mesh.mjs';
import { shapes } from './geom.mjs';
import { addWear } from './wear.mjs';

export const lerp = (rows, z, k) => { if (!rows?.length) return 0; if (z <= rows[0].z) return rows[0][k]; for (let i = 1; i < rows.length; i++) if (z <= rows[i].z) { const a = rows[i - 1]; const b = rows[i]; return a[k] + ((b[k] - a[k]) * (z - a.z)) / (b.z - a.z); } return rows.at(-1)[k]; };
export const deckOf = (P) => (z) => lerp(P.stations, z, 'deckY');
export const resolveAt = (at, deck) => [at[0], typeof at[1] === 'string' ? deck(at[2]) + Number(at[1].slice(4) || 0) : at[1], at[2]];
// 分區可以用比例寫：x 占半寬、y 占甲板高、z 占全長；大小占全寬、甲板高、全長
export function zoneBox(z, { deck, dims }) {
  if (!z.frac) return { at: z.at ? resolveAt(z.at, deck) : null, size: z.size, z0: z.z0, z1: z.z1, y0: z.y0, y1: z.y1, r: z.r, to: z.to };
  const L = dims.length; const B = dims.beam; const Z = z.at ? z.at[2] * L : ((z.z0 + z.z1) / 2) * L; const H = deck(Z);
  return { at: z.at && [z.at[0] * (B / 2), z.at[1] * H, Z], size: z.size && [z.size[0] * B, z.size[1] * H, z.size[2] * L], z0: z.z0 !== undefined ? z.z0 * L : undefined, z1: z.z1 !== undefined ? z.z1 * L : undefined, y0: z.y0 !== undefined ? z.y0 * H : undefined, y1: z.y1 !== undefined ? z.y1 * H : undefined, r: z.r && z.r * B, to: z.to && [z.to[0] * (B / 2), z.to[1] * H, z.to[2] * L] };
}
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
export function addAnchors(doc, root, A, ctx) {
  const put = (name, at, extras, parent = root) => { if (find(doc, name)) throw new Error(`接點 ${name} 重複`); const n = doc.createNode(name).setTranslation(at.map((x) => r(x, 5))).setExtras(clean(extras)); parent.addChild(n); return n; };
  for (const z of A.zones || []) {
    const b = zoneBox(z, ctx); if (z.shape === 'section' && (b.z0 === undefined || b.z1 === undefined)) throw new Error(`分區 ${z.zone} 是站位剖面，要寫 z0、z1`); if (z.shape === 'box' && !(b.at && b.size)) throw new Error(`分區 ${z.zone} 是盒，要寫 at、size`); if (['sphere', 'capsule'].includes(z.shape) && !(b.at && b.r)) throw new Error(`分區 ${z.zone} 要寫 at、r`);
    put(`zone_${z.zone}`, b.at || [0, ((b.y0 ?? 0) + (b.y1 ?? 0)) / 2, (b.z0 + b.z1) / 2], { shape: z.shape, size: b.size, r: b.r, to: b.to, z0: b.z0, z1: b.z1, y0: b.y0, y1: b.y1, parent: z.parent });
  }
  for (const [n, p] of Object.entries(A.points || {})) put(n, resolveAt(p.at, ctx.deck), { dir: p.dir || [0, 1, 0], sizeM: p.sizeM ?? 2, zone: p.zone });
  for (const [n, p] of Object.entries(A.eyes || {})) put(`eye_${n}`, resolveAt(p.at, ctx.deck), { dir: p.dir || [0, 0, -1] });
  for (const [n, p] of Object.entries(A.marks || {})) put(`mark_${n}`, resolveAt(p.at, ctx.deck), { dir: p.dir, up: p.up || [0, 1, 0], size: p.size });
  for (const [n, p] of Object.entries(A.kits || {})) put(`kit_${n}`, resolveAt(p.at, ctx.deck), { dir: p.dir || [0, 1, 0] });
  for (const [n, p] of Object.entries(A.hardpoints || {})) put(`station_${n}`, resolveAt(p.at, ctx.deck), { dir: p.dir || [0, 0, -1], kinds: p.kinds, maxKg: p.maxKg });
  for (const [n, p] of Object.entries(A.muzzles || {})) { const par = p.joint ? find(doc, p.joint) : root; if (!par) throw new Error(`砲口 ${n} 找不到轉軸 ${p.joint}`); put(`muzzle_${n}`, resolveAt(p.at, ctx.deck), { dir: p.dir || [0, 0, -1] }, par); }
  (A.cuts || []).forEach((c, i) => (typeof c === 'number' ? put(`cut_${i + 1}`, [0, 0, c], { axis: 'z', at: c }) : put(`cut_${c.id}`, [c.axis === 'x' ? c.at : 0, c.axis === 'y' ? c.at : 0, c.axis === 'z' ? c.at : 0], { axis: c.axis, at: c.at })));
  addWear(root, A, (at) => resolveAt(at, ctx.deck).map((x) => r(x, 4)));
  const chunks = {};
  for (const [n, c] of Object.entries(A.chunks || {})) { chunks[n] = clean({ zone: c.zone, nodes: c.nodes, pivot: c.pivot, fall: c.fall }); for (const x of c.nodes) if (!find(doc, x)) { if (!c.shapes) throw new Error(`分塊 ${n} 的節點 ${x} 不存在`); const node = doc.createNode(x).setMesh(meshOf(doc, x, [...shapes(c.shapes).values()])); root.addChild(node); } }
  return chunks;
}
