// 飛機的遠距層：由最細那一層減出來。樣板（make.mjs）和 F/A-18E（../fa18e.mjs）共用這一份。
// 切開的幾塊在 LOD1 也要有（僚機平常畫 LOD1，斷開時要換得過去）：patch.json 的 far 只做整架，所以在這裡做。
// 能收的輪子、艙門、會轉的螺旋槳與能掉的副油箱自己一個節點，附加資料寫 of（規則在 docs/howto/models/format.md），遠看也能收、能掉。
// 節點名稱全檔不能重複，只有網格層（〈名字〉_m）可以，所以每一層底下叫 intact_m、body_m、gearMR_m…
import { extra, find, nodes, triangles } from '../../lib/doc.mjs';
import { remake } from '../../lib/far.mjs';
import { lumpsOf, subset } from '../../lib/lumps.mjs';
import { closest, takeOff } from '../../lib/wear.mjs';

const SRC = 'far-src'; const AXIS = ['pivot', 'axis', 'min', 'max', 'rate', 'base', 'slide'];
/** 每一件最少幾個三角形（LOD1、LOD2、LOD3）：再少，輪子就看不出是輪子 */
const LEAST = [320, 260, 240];
// 遠距層裡不能同名的：propDisc_m → propDisc1_m
const nth = (name, i) => name.replace(/_m$/, `${i + 1}_m`);
const moves = (n) => { const x = n.getExtras(); return Boolean(x.axis && Number.isFinite(x.min)); };
const count = (n) => triangles(n).length / 9;
// 照樣抄一份：網格重建一個（裡面的片共用），拿掉東西才不會動到本尊
function copy(d, n) {
  const c = d.createNode(n.getName()).setExtras({ ...n.getExtras() }).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale());
  if (n.getMesh()) { const m = d.createMesh(n.getMesh().getName()); for (const p of n.getMesh().listPrimitives()) m.addPrimitive(p); c.setMesh(m); } for (const k of n.listChildren()) c.addChild(copy(d, k)); return c;
}
const wipe = (n) => { n.listChildren().forEach(wipe); n.getMesh()?.dispose(); n.dispose(); };

// 減面以後零件頂端和機身會差幾公分（輪艙縮掉了）：差超過 near 就整件搬回去貼著，和 lib/far.mjs 的 settle 同一個道理。回傳要搬多少
const NEAR = 0.04;
function gap(a, b) {
  let best = Infinity; let to = [0, 0, 0]; const one = (p, q, k) => { // p 的每個角到 q 的每一面
    const F = []; for (let i = 0; i < q.length; i += 9) F.push([0, 3, 6].map((j) => [q[i + j], q[i + j + 1], q[i + j + 2]]));
    for (let i = 0; i < p.length; i += 3) { const v = [p[i], p[i + 1], p[i + 2]]; for (const f of F) { let low = 0; for (let j = 0; j < 3; j++) { const c = [f[0][j], f[1][j], f[2][j]]; low = Math.max(low, Math.min(...c) - v[j], v[j] - Math.max(...c)); } if (low >= best) continue; const h = closest(v, ...f); const l = Math.hypot(h[0] - v[0], h[1] - v[1], h[2] - v[2]); if (l < best) { best = l; to = h.map((x, j) => k * (x - v[j])); } } }
  }; one(a, b, 1); one(b, a, -1); return best > NEAR ? to : [0, 0, 0];
}
// 零件裡的大塊（輪艙蓋靠一根細撐桿連著支柱）減面以後會被當碎塊丟掉，收起來就看到艙裡。佔整件百分之三以上面積的塊，做完有一半以上不見了就回傳它的方塊，另外減一次再併回去
const BIG = 0.03; const CLOSE = 0.03;
function lost(n, far) {
  const P = triangles(n, { deep: false }); const F = triangles(far); const base = [0]; for (const p of n.getMesh().listPrimitives()) base.push(base.at(-1) + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3);
  const at = (T, i) => [0, 3, 6].map((k) => [T[i + k], T[i + k + 1], T[i + k + 2]]); const size = ([a, b, c]) => { const u = b.map((v, k) => v - a[k]); const w = c.map((v, k) => v - a[k]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; };
  const near = (v) => { for (let i = 0; i < F.length; i += 9) { let out = 0; for (let k = 0; k < 3; k++) out = Math.max(out, Math.min(F[i + k], F[i + 3 + k], F[i + 6 + k]) - v[k], v[k] - Math.max(F[i + k], F[i + 3 + k], F[i + 6 + k])); if (out < CLOSE && Math.hypot(...closest(v, ...at(F, i)).map((x, k) => x - v[k])) < CLOSE) return true; } return false; };
  const L = lumpsOf(n).map((l) => ({ l, tris: l.tris.map(([k, t]) => at(P, (base[k] + t) * 9)) })).map((x) => ({ ...x, area: x.tris.reduce((s, t) => s + size(t), 0) })); const all = L.reduce((s, x) => s + x.area, 0);
  return L.filter((x) => x.area > all * BIG && x.tris.reduce((s, t) => s + (near([0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3)) ? 0 : size(t)), 0) > x.area / 2).map(({ l }) => Object.fromEntries(['x', 'y', 'z'].map((a, k) => [a, [l.lo[k], l.hi[k]]])));
}
// 小塊但是伸在最外面的（浮筒尾端的水舵），面積不到百分之三、上面不管，減掉以後整件會短一截。回傳每一塊的方塊，和哪幾層少了它
const span = (T) => { const lo = [Infinity, Infinity, Infinity]; const hi = lo.map((v) => -v); for (let i = 0; i < T.length; i++) { lo[i % 3] = Math.min(lo[i % 3], T[i]); hi[i % 3] = Math.max(hi[i % 3], T[i]); } return { lo, hi }; };
function short(n, fars) {
  const all = span(triangles(n)); const most = Math.max(0.05, Math.min(0.12, Math.max(...all.hi.map((v, k) => v - all.lo[k])) * 0.05)); const F = fars.map((f) => span(triangles(f)));
  return lumpsOf(n).map((l) => ({ pick: Object.fromEntries(['x', 'y', 'z'].map((a, k) => [a, [l.lo[k], l.hi[k]]])), layers: F.flatMap((f, i) => (l.lo.some((v, k) => f.lo[k] - v > most || l.hi[k] - f.hi[k] > most) ? [i] : [])) })).filter((x) => x.layers.length);
}

// 減完的一片照「離哪一份近」分成兩份：近 a 的搬進新的網格，回傳它。扁成一條線的三角形算不出距離，跳過
function apartBy(d, node, [a, b]) {
  const dist = (v, T) => { let best = Infinity; for (let i = 0; i < T.length; i += 9) { const h = closest(v, [T[i], T[i + 1], T[i + 2]], [T[i + 3], T[i + 4], T[i + 5]], [T[i + 6], T[i + 7], T[i + 8]]); const l = Math.hypot(h[0] - v[0], h[1] - v[1], h[2] - v[2]); if (l < best) best = l; } return best; };
  const T = triangles(node); const out = d.createMesh(); const mesh = node.getMesh(); let at = 0;
  for (const p of mesh.listPrimitives()) { const n = (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3; const list = [[], []]; for (let i = 0; i < n; i++, at += 9) { const c = [0, 1, 2].map((k) => (T[at + k] + T[at + 3 + k] + T[at + 6 + k]) / 3); list[dist(c, a) < dist(c, b) ? 0 : 1].push(i); } if (!list[0].length) continue; out.addPrimitive(subset(d, p, list[0])); mesh.removePrimitive(p); if (list[1].length) mesh.addPrimitive(subset(d, p, list[1])); p.dispose(); }
  return out;
}

/** 遠看也要能動、能掉的：起落架與艙門、螺旋槳，加上 drops 圈出來會整塊掉的（副油箱、浮筒） */
export const apart = (root, drops) => [...root.listChildren().filter((n) => moves(n) && /^(gear|door|prop)/.test(n.getName())).map((n) => n.getName()), ...Object.entries(drops).filter(([, x]) => x.pick).map(([id]) => `drop_${id}`)];
/**
 * lods＝每一層機身的三角形數、piece＝切開的塊留幾成、of＝能單獨動或單獨掉的零件（不寫就照 apart）。
 * keep＝減面時不准碰的小塊（和 drops 的 pick 同一種方塊）：細長的會被減面工具換成一根四角柱，扁的、只露一面的換完就變薄變暗，圈起來照原樣留著。
 * fine＝機身最遠一層怎麼把標誌、色帶、窗框切清楚（見 lib/far.mjs 的 plain）；標誌和底色對比低的不要開，會切出一塊一塊的
 * discs(第幾層, 名字)＝那一層的轉盤網格（整架的座標）；近層有轉盤才會問
 * more(塊的名字)＝那一塊在 LOD1 還要帶著什麼：節點（照它現在的位置）或網格（整架的座標）
 */
export async function distant(d, root, { lods, piece, of, keep, fine = null }, more = () => [], discs = null) {
  const scene = d.getRoot().listScenes()[0]; const src = copy(d, root).setName(SRC); scene.addChild(src); const drops = extra(root, 'drops') || {}; of ??= apart(root, drops); const under = (n) => nodes(d, [n]);
  takeOff(d, SRC, Object.fromEntries(Object.entries(drops).filter(([id, x]) => x.pick && of.includes(`drop_${id}`)))); const inside = new Map([...under(src)].map((x) => [x.name, x.node]));
  const spin = []; for (const n of src.listChildren().filter((c) => c.getExtras().blur)) { spin.push({ name: n.getName(), blur: n.getExtras().blur }); src.removeChild(n); wipe(n); } // 轉盤不減面：每一層另外給
  const all = [...under(src)].reduce((t, { node }) => t + (node.getExtras().piece || !node.getMesh() ? 0 : triangles(node, { deep: false }).length / 9), 0);
  // 能動的零件：各減三層，先收著
  const parts = []; for (const id of of) {
    const n = inside.get(id); if (!n) throw new Error(`遠距層要單獨動的零件 ${id}，平常版沒有`); if (n.getParentNode() !== src) throw new Error(`遠距層的零件 ${id} 掛在 ${n.getParentNode().getName()} 底下，這裡只會做直接掛在機身上的`);
    const tris = count(n); const want = lods.map((t, i) => Math.round(Math.min(tris, Math.max(LEAST[i], (tris * t) / all)))); src.removeChild(n); const x = { ...n.getExtras() }; const turns = moves(n); const at = turns ? n.getTranslation() : [0, 0, 0]; const cut = d.createNode(`cut-${id}`).addChild(n); scene.addChild(cut); n.setExtras({});
    // 轉快了要讓開的那一件（槳葉）：和槳帽一起減（分開減，不相連的葉片會被當碎塊丟掉），減完照離誰近再分開；最遠一層不分，整根軸一起讓開
    const hide = spin.find((s) => s.blur.of === id)?.blur.hide; const kid = hide && n.listChildren().find((c) => c.getName() === hide); const two = kid && [triangles(kid), triangles(n, { skip: (x) => x === kid })];
    await remake(d, want, { root: `cut-${id}`, one: true });
    const main = lods.map((_, i) => find(d, `LOD${i + 1}`)); const gone = lost(n, main[0]); const back = gone.length ? [{ pick: gone, layers: lods.map((_, i) => i) }] : [];
    const tips = gone.length ? [] : short(n, main); if (tips.length) back.push({ pick: tips.map((x) => x.pick), layers: [...new Set(tips.flatMap((x) => x.layers))] });
    main.forEach((m, i) => m.setName(`far-main-${i + 1}`));
    n.setName(`own-${id}`); // takeOff 不看 drop_ 開頭的
    for (const { pick, layers } of back) { // 不見的塊另外減一次，併回少了它的那幾層
      takeOff(d, `cut-${id}`, { gone: { pick } }); const g = find(d, 'drop_gone'); const m = g.getWorldMatrix(); g.getParentNode().removeChild(g); const own = d.createNode(`cut-gone-${id}`).addChild(g.setMatrix(m)); scene.addChild(own); const part = count(g); await remake(d, want.map((t) => Math.max(24, Math.round((t * part) / tris))), { root: `cut-gone-${id}`, one: true });
      for (const [i, a] of main.entries()) { const f = find(d, `LOD${i + 1}`); if (layers.includes(i)) for (const p of f.getMesh().listPrimitives()) a.getMesh().addPrimitive(p); scene.removeChild(f); wipe(f); } wipe(own);
    }
    main.forEach((m, i) => m.setName(`LOD${i + 1}`));
    const blade = two && { name: hide, far: main.slice(0, -1).map((m) => apartBy(d, m, two)) };
    parts.push({ id, at, blade, extras: { of: id, ...(turns && Object.fromEntries(AXIS.filter((k) => x[k] !== undefined).map((k) => [k, x[k]]))) }, far: lods.map((_, i) => { const f = find(d, `LOD${i + 1}`); scene.removeChild(f); return f.setName(`far-${id}-${i + 1}`); }) }); wipe(cut);
  }
  // 切開的塊
  const held = []; for (const n of [...src.listChildren()].filter((c) => c.getExtras().piece)) {
    const name = n.getName(); src.removeChild(n); const cut = d.createNode(`cut-${name}`).addChild(n.setExtras({})); scene.addChild(cut); for (const m of more(name)) cut.addChild(typeof m.listPrimitives === 'function' ? d.createNode(`cut-${name}-more`).setMesh(m) : copy(d, m));
    await remake(d, [Math.round(count(cut) * piece)], { root: `cut-${name}` }); const f = find(d, 'LOD1'); scene.removeChild(f); held.push([name, f.setName(`far-${name}`)]); wipe(cut);
  }
  // 照原樣留著的小塊，最後併回機身那一片
const kept = lods.map(() => []); for (const [k, box] of (keep || []).entries()) { // 一塊一塊做：減面工具會把離最大那一塊太遠的當碎塊丟掉
    takeOff(d, SRC, { [`keep_${k}`]: { pick: [box] } }); const n = [...under(src)].find((x) => x.name === `drop_keep_${k}`).node; n.getParentNode().removeChild(n); const cut = d.createNode(`cut-keep-${k}`).addChild(n); scene.addChild(cut); await remake(d, lods.map(() => count(n) + 1), { root: `cut-keep-${k}`, one: true });
    for (const [i, l] of kept.entries()) { const f = find(d, `LOD${i + 1}`); scene.removeChild(f); l.push(f.setName(`far-keep-${k}-${i + 1}`)); } wipe(cut);
  }
  // 機身：能動的零件已經搬走，剩下的併成一片
  await remake(d, lods, { root: SRC, one: true, fine }); wipe(src);
  for (const [i] of lods.entries()) {
    const L = find(d, `LOD${i + 1}`); const whole = L.getMesh(); whole.setName('intact_m'); for (const n of kept[i]) { for (const p of n.getMesh().listPrimitives()) whole.addPrimitive(p); wipe(n); } L.setMesh(null).addChild(d.createNode('intact_m').setMesh(whole)); const body = triangles(L); if (!i) for (const [name, n] of held) { n.getMesh().setName(`${name}_m`); L.addChild(n.setName(`${name}_m`).setExtras({ piece: true })); }
    for (const { id, at, extras, far, blade } of parts) { const mesh = far[i].getMesh(); const nm = `${id.replace(/^drop_/, '')}_m`; mesh.setName(nm); far[i].dispose(); const n = d.createNode(nm).setExtras(extras); const m = extras.axis ? d.createNode(nm) : n; m.setMesh(mesh); if (m !== n) n.setTranslation(at).addChild(m); L.addChild(n); m.setTranslation(at.map((v) => -v)); const by = gap(triangles(m), body); m.setTranslation(at.map((v, k) => by[k] - v));
      if (blade?.far[i]) n.addChild(d.createNode(nth(blade.name, i)).setMesh(blade.far[i].setName(nth(blade.name, i))).setTranslation(m.getTranslation()));
    }
    for (const { name, blur } of spin) { const { hide, ...rest } = blur; L.addChild(d.createNode(nth(name, i)).setExtras({ blur: hide && i < lods.length - 1 ? { ...rest, hide: nth(hide, i) } : rest }).setMesh(discs(i + 1, nth(name, i)))); }
  }
  // 這時還沒烤接觸陰影與髒污，減面工具會先填滿白色（＝全髒）；拿掉，讓管線對每一層重新烤
  for (const r of scene.listChildren()) if (/^LOD[1-9]$/.test(r.getName())) r.traverse((n) => { for (const p of n.getMesh()?.listPrimitives() || []) p.setAttribute('COLOR_0', null); });
}
