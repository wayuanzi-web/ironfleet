// 壞掉要用的兩樣：破口樣板的位置（breaches）、會掉的零件（drops）。匯入的和自己做的用同一種寫法、走這一段。
// 建模時只把寫法記在根節點的附加資料、把要掉的零件搬到自己的節點 drop_<代號>；位置與大小由 hull.mjs 從成品量。
import { bbox, extra, find, nodes, primTris, roots, triangles } from './doc.mjs';
import { inBox, lumpsOf, subset } from './lumps.mjs';
import { mountsOf } from './mounts.mjs';
import { r } from './util.mjs';
export const WHEN = { breach: 0.7, drop: 1 }; // 那一區壞到幾成才出現、才掉：三級受損是 0.35、0.7、1
export const dropNode = (id) => `drop_${id}`;
const moving = (n) => { const x = n.getExtras(); return Boolean((x.axis && Number.isFinite(x.min)) || x.turret || x.gun); };
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
// 記下來。高度的 "deck+1" 先換成公尺；同一個代號寫兩次會停
export function addWear(root, A, at) {
  const out = {}; for (const k of ['breaches', 'drops']) { if (!Object.keys(A[k] || {}).length) continue; const had = extra(root, k) || {}; out[k] = { ...had }; for (const [id, x] of Object.entries(A[k])) { if (had[id]) throw new Error(`${k === 'drops' ? '會掉的零件' : '破口'} ${id} 重複`); out[k][id] = { ...x, ...(x.at && { at: at(x.at) }), ...(x.pivot && { pivot: at(x.pivot) }) }; } }
  if (Object.keys(out).length) root.setExtras({ ...root.getExtras(), ...out });
}
// 不會動、也不是接點的網格：整塊挑從這裡面挑。piece＝飛機斷開用的塊，平常不畫，裡面那一份也要一起拿掉
function still(root) { const out = []; const go = (n) => { for (const c of n.listChildren()) { if (moving(c) || c.getName().startsWith('drop_')) continue; if (c.getMesh()) out.push(c); go(c); } }; go(root); return out; }
// 會掉的零件只給畫面用：沉沒資料的船形照「零件還沒掉」量。搬走的三角形原本屬於哪個節點，記在這裡（全船座標），sink.mjs 的 skin() 算回去。只在建模當下用，不寫進檔案
const MOVED = new WeakMap(); export const movedFrom = (doc, name) => MOVED.get(doc)?.get(name) || [];
// 細節零件（detail/ 的代號）→ 它跟哪一件一起掉。known＝全部的細節零件（不管現在做到幾級），low＝平常版也有的（第 5 級的只在近景）
export function fallsOf(drops, { known, low }) {
  const out = new Map(); for (const [id, x] of Object.entries(drops || {})) { for (const n of x.items || []) { if (out.has(n)) throw new Error(`會掉的零件 ${out.get(n)} 和 ${id} 都寫了 ${n}`); if (!known(n)) throw new Error(`會掉的零件 ${id} 的細節零件 ${n} 不存在（items 寫 detail/ 裡的代號）`); out.set(n, id); } if (x.items?.length && !x.items.some(low) && !['nodes', 'mounts', 'pick'].some((k) => x[k]?.length)) throw new Error(`會掉的零件 ${id} 只寫了第 5 級的細節零件：那些只在近景，平常版沒有東西可以掉。和它底下的東西寫成同一件`); }
  return out;
}
// 放會掉的細節零件的節點。只有 items：就是 drop_<代號>；同一件還有 pick：drop_<代號> 是空的，底下 _b 放細節零件、_a 放圈出來的
export function dropHome(doc, R, id, x) { const g = doc.createNode(dropNode(id)); R.addChild(g); if (!x.pick) return g; const n = doc.createNode(`${dropNode(id)}_b`); g.addChild(n); return n; }
// 把 pick 圈到的整塊搬到 drop_<代號>。平常版和近景用同一組方塊各做一次。只動有寫 pick 的；三角形一個不多一個不少
export function takeOff(doc, rootName, drops = extra(find(doc, rootName), 'drops') || {}) {
  const root = find(doc, rootName); const list = Object.entries(drops).filter(([, x]) => x.pick); if (!list.length) return [];
  const log = []; const taken = new Map(); const from = still(root); const lumps = new Map(from.map((n) => [n, lumpsOf(n)])); const cut = new Map();
  for (const [id, x] of list) {
    const got = []; for (const n of from) { if (x.on && !n.getExtras().piece && !x.on.includes(n.getName())) continue; for (const l of lumps.get(n)) { if (!x.pick.some((b) => inBox(l, b))) continue; const by = taken.get(l); if (by) throw new Error(`會掉的零件 ${by} 和 ${id} 挑到同一塊（${l.lo.map((v) => r(v, 2))} 到 ${l.hi.map((v) => r(v, 2))}）`); taken.set(l, id); got.push([n, l]); (cut.get(n) || cut.set(n, []).get(n)).push(...l.tris); } }
    const real = got.filter(([n]) => !n.getExtras().piece); if (!real.length) throw new Error(`會掉的零件 ${id} 在${rootName === 'CLOSE' ? '近景' : '平常版'}一塊都沒挑到：整塊都在方塊裡才算。用 look <檔> --lumps <節點> 看有哪些塊`);
    const mesh = doc.createMesh(dropNode(id)); const m = real[0][0]; const same = real.every(([n]) => n.getWorldMatrix().every((v, i) => Math.abs(v - m.getWorldMatrix()[i]) < 1e-9)); if (!same) throw new Error(`會掉的零件 ${id} 橫跨位置不同的節點 ${[...new Set(real.map(([n]) => n.getName()))].join('、')}：用 on 指定其中一個，其餘另寫一件`);
    let tris = 0; const home = []; for (const n of new Set(real.map(([q]) => q))) for (const [k, p] of n.getMesh().listPrimitives().entries()) { const t = real.filter(([q]) => q === n).flatMap(([, l]) => l.tris.filter(([i]) => i === k).map(([, i]) => i)).sort((a, b) => a - b); if (t.length) { mesh.addPrimitive(subset(doc, p, t)); home.push([n.getName(), tris, tris += t.length]); } }
    const halves = got.filter(([n]) => n.getExtras().piece).reduce((q, [, l]) => q + l.tris.length, 0); if (halves && halves !== tris) throw new Error(`會掉的零件 ${id} 被斷開的切面切過：換一個不會被切到的，或把切面移開`);
    const group = x.items && find(doc, dropNode(id)); const nm = group ? `${dropNode(id)}_a` : dropNode(id); if (find(doc, nm)) throw new Error(`已經有節點 ${nm}`); const node = doc.createNode(nm).setMesh(mesh); if (group) group.addChild(node.setMatrix(m.getWorldMatrix())); else m.getParentNode().addChild(node.setMatrix(m.getMatrix())); const T = triangles(node, { deep: false }); const kept = MOVED.get(doc) || MOVED.set(doc, new Map()).get(doc); for (const [n, a, b] of home) (kept.get(n) || kept.set(n, []).get(n)).push(T.slice(a * 9, b * 9)); log.push(`${dropNode(id)}：挑出 ${real.length} 塊、${tris} 個三角形`);
  }
  for (const [n, tris] of cut) { const prims = n.getMesh().listPrimitives(); for (const [k, p] of prims.entries()) { const gone = new Set(tris.filter(([i]) => i === k).map(([, i]) => i)); if (!gone.size) continue; const rest = Array.from({ length: primTris(p) }, (_, i) => i).filter((i) => !gone.has(i)); n.getMesh().removePrimitive(p); if (rest.length) n.getMesh().addPrimitive(subset(doc, p, rest)); } if (!n.getMesh().listPrimitives().length) { if (n.listChildren().length) n.setMesh(null); else n.dispose(); } }
  return log;
}
// 船身的三角形，不算會掉的細節零件：它們平常在擺放表裡，本來就不算進船形、甲板高度圖、整體大小與塗裝座標的外框，搬到 drop_ 底下以後也一樣不算
export function bodyTris(root) { const loose = new Set(Object.entries(extra(root, 'drops') || {}).filter(([, x]) => x.items?.length).map(([id, x]) => (x.pick ? `${dropNode(id)}_b` : dropNode(id)))); return triangles(root, { skip: (n) => loose.has(n.getName()) || n.getExtras().blur !== undefined }); }
// 這一件是哪些節點、哪幾座小砲
export const dropParts = (id, x) => ({ nodes: [...(x.nodes || []), ...(x.pick || x.items ? [dropNode(id)] : [])], mounts: x.mounts || [] });
// 會畫出來的三角形，帶著「跟哪個轉軸走」。小砲另外擺，不算
function surface(root) { const by = new Map(Object.entries(extra(root, 'drops') || {}).flatMap(([id, x]) => dropParts(id, x).nodes.map((n) => [n, id]))); const out = []; const go = (n, joint, drop) => { if (n.getExtras().piece) return; const j = moving(n) ? n.getName() : joint; const d = by.get(n.getName()) ?? drop; const t = triangles(n, { deep: false }); if (t.length) out.push({ t, joint: j, drop: d }); for (const c of n.listChildren()) go(c, j, d); }; go(root, null, null); return out; }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
// 三角形上離 p 最近的一點
export function closest(p, a, b, c) {
  const ab = sub(b, a); const ac = sub(c, a); const ap = sub(p, a); const d1 = dot(ab, ap); const d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a; const bp = sub(p, b); const d3 = dot(ab, bp); const d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b; const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c); const d5 = dot(ab, cp); const d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c; const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, ac, d2 / (d2 - d6)); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))); const k = 1 / (va + vb + vc); return add(add(a, ab, vb * k), ac, vc * k);
}
const FACING = 0.2;
// 離 p 最近的表面；dir 有寫就只看朝那一邊的面。回傳 { at, n 那個三角形的法線, joint, d }
function nearest(S, p, max, dir = null) {
  let best = null; for (const { t, joint, drop } of S) for (let i = 0; i < t.length; i += 9) { const lim = best ? best.d : max; let far = false; for (let k = 0; k < 3 && !far; k++) far = Math.min(t[i + k], t[i + 3 + k], t[i + 6 + k]) > p[k] + lim || Math.max(t[i + k], t[i + 3 + k], t[i + 6 + k]) < p[k] - lim; if (far) continue; const [a, b, c] = [0, 3, 6].map((o) => [t[i + o], t[i + o + 1], t[i + o + 2]]); const g = cross(sub(b, a), sub(c, a)); const l = Math.hypot(...g); if (l < 1e-9) continue; const n = g.map((x) => x / l); if (dir && dot(n, dir) < FACING) continue; const q = closest(p, a, b, c); const d = Math.hypot(...sub(q, p)); if (d <= lim && (!best || d < best.d)) best = { at: q, n, joint, drop, d }; } return best;
}
// 洞那一帶的平均朝外方向：取洞的半徑內、和最近那一面大致同向的
function facing(S, o, size) { const R = Math.min(...size) / 2; let sum = [0, 0, 0]; for (const { t } of S) for (let i = 0; i < t.length; i += 9) { const [a, b, c] = [0, 3, 6].map((k) => [t[i + k], t[i + k + 1], t[i + k + 2]]); if ([0, 1, 2].some((k) => Math.min(a[k], b[k], c[k]) > o.at[k] + R || Math.max(a[k], b[k], c[k]) < o.at[k] - R)) continue; const g = cross(sub(b, a), sub(c, a)); const l = Math.hypot(...g); if (l < 1e-9 || dot(g, o.n) / l < 0.5 || Math.hypot(...sub(closest(o.at, a, b, c), o.at)) > R) continue; sum = add(sum, g.map((x) => (x / l) * Math.min(l, R * R))); } return unit(Math.hypot(...sum) > 1e-9 ? sum : o.n); }
const span = (z) => (z.shape === 'section' ? [z.z0, z.z1] : z.shape === 'box' ? [z.at[2] - z.size[2] / 2, z.at[2] + z.size[2] / 2] : z.shape === 'capsule' ? [Math.min(z.at[2], z.to[2]) - z.r, Math.max(z.at[2], z.to[2]) + z.r] : [z.at[2] - z.r, z.at[2] + z.r]);
export const REACH = { ship: 2, sub: 2, fixed: 1 }; const NEAR = 0.5; const RIM = 8; // 寫的位置離表面多遠以內會自動貼上去（公尺）；其他種類 0.5
// 寫的是大概位置，這裡貼到最近的外表面、量出朝外的方向。zones＝hull.json 的分區
export function breachesOf(doc, { type, zones, ref, err }) {
  const root = roots(doc).find((n) => n.getName() === 'LOD0'); const list = Object.entries(extra(root, 'breaches') || {}); if (!list.length) return null; const S = surface(root); const max = REACH[type] ?? NEAR; const by = new Map(zones.map((z) => [z.zone, z])); const out = {};
  for (const [id, x] of list) {
    const say = (t) => err.push(`${ref} 的破口 ${id} ${t}`); const z = by.get(x.zone); if (!z) { say(`屬於分區 ${x.zone}，沒有這一區`); continue; } const dir = x.dir && unit(x.dir); const o = nearest(S, x.at, max, dir);
    if (!o) { const far = nearest(S, x.at, 1e9, dir); say(`離表面超過 ${max} 公尺${far ? `，最近的表面在 ${far.at.map((v) => r(v, 2)).join('、')}` : ''}${dir ? '（只看朝 dir 那一邊的面）' : ''}`); continue; }
    const n = dir || facing(S, o, x.size); const [z0, z1] = span(z); const room = Math.max(...x.size) / 2 + max; if (o.at[2] < z0 - room || o.at[2] > z1 + room) { say(`在 z ${r(o.at[2], 1)}，分區 ${x.zone} 是 ${r(z0, 1)} 到 ${r(z1, 1)}：寫錯區了？`); continue; }
    // 洞的邊緣有一半以上不在表面上，貼圖會懸在外面
    const u = unit(Math.abs(n[1]) < 0.9 ? cross([0, 1, 0], n) : cross(n, [1, 0, 0])); const v = cross(n, u); let off = 0; for (let k = 0; k < RIM; k++) { const a = (k * 2 * Math.PI) / RIM; const q = add(add(o.at, u, (Math.cos(a) * x.size[0]) / 2.5), v, (Math.sin(a) * x.size[1]) / 2.5); if (!nearest(S, q, 0.35 * Math.max(...x.size), n)) off++; } if (off > RIM / 2) { say(`有一大半懸在外面（${x.size.join('×')} 公尺太大，或太靠邊）`); continue; }
    out[id] = clean({ zone: x.zone, at: o.at.map((q) => r(q, 2)), dir: n.map((q) => r(q, 2)), size: x.size.map((q) => r(q, 2)), look: x.look || 'hole', when: x.when ?? WHEN.breach, deepM: x.deepM ? r(x.deepM, 2) : undefined, joint: o.joint ?? undefined, drop: o.drop ?? undefined });
  } return out;
}
const BODY = new Set(['hull', 'deck', 'super', 'fine', 'intact', 'airframe', 'body', 'base', 'LOD0', 'LOD0_m']);
// 會掉的零件：成品裡是哪些節點、哪幾座小砲，多大、在哪
export function dropsOf(doc, { zones, ref, err, protoBox }) {
  const root = roots(doc).find((n) => n.getName() === 'LOD0'); const list = Object.entries(extra(root, 'drops') || {}); if (!list.length) return null; const mounts = new Map(mountsOf(root.getExtras()).map((m) => [m.id, m])); const has = new Set(zones.map((z) => z.zone)); const used = new Map(); const out = {}; const mine = new Set([...nodes(doc, [root])].map((x) => x.name));
  for (const [id, x] of list) {
    const say = (t) => err.push(`${ref} 會掉的零件 ${id} ${t}`); if (!has.has(x.zone)) say(`屬於分區 ${x.zone}，沒有這一區`); const { nodes: ns, mounts: ms } = dropParts(id, x); const p = []; let ok = true; const stop = (t) => { say(t); ok = false; };
    for (const n of [...ns, ...ms.map((m) => `mount:${m}`)]) { if (used.has(n)) stop(`和 ${used.get(n)} 都寫了 ${n}`); used.set(n, id); }
    for (const n of ns) { const q = mine.has(n) && find(doc, n); if (!q) { stop(x.items?.length && n === dropNode(id) ? '在平常版沒有東西可以掉：細節零件的等級比 spec.json 的 level 高，或只有第 5 級（要和 pick 圈到的、或第 3、4 級的細節零件寫成同一件）' : `的節點 ${n} 不存在`); continue; } if (BODY.has(n)) { stop(`寫了主體 ${n}：用 pick 圈出要掉的那幾塊`); continue; } if (q.getExtras().piece) { stop(`寫了斷開用的塊 ${n}：那是整架斷開時用的，不寫在這裡`); continue; } const t = triangles(q); if (!t.length) stop(`的節點 ${n} 沒有網格`); for (const v of t) p.push(v); }
    for (const m of ms) { const q = mounts.get(m); if (!q) { stop(`的砲座 ${m} 不存在`); continue; } const b = protoBox(q); if (!b) { stop(`的砲座 ${m} 畫在船身裡，拿不下來：先用 split 切出來，再寫 nodes`); continue; } for (const v of b) p.push(v); } if (!ok) continue; const b = bbox(p);
    out[id] = clean({ zone: x.zone, ...(ns.length && { nodes: ns }), ...(ms.length && { mounts: ms }), at: b.lo.map((v, k) => r((v + b.hi[k]) / 2, 2)), lo: b.lo.map((v) => r(v, 2)), hi: b.hi.map((v) => r(v, 2)), when: x.when ?? WHEN.drop, pivot: x.pivot?.map((v) => r(v, 2)), fall: x.fall && unit(x.fall).map((v) => r(v, 2)), floats: x.floats || undefined, kg: x.kg });
  } return out;
}
