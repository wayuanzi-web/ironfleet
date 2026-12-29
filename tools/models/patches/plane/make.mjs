// 螺旋槳機樣板：一份參數（plan）→ 整架的 LOD0–3、關節、座艙、切塊、塗裝。加一架只寫參數：
//   import { make } from './plane/make.mjs'; import { PLAN } from './某型/plan.mjs'; export default (d) => make(d, PLAN);
// form＝外形算式，fill＝補參數，skin＝機身與翼，parts＝零件，seat＝座艙，breaks＝斷面，paint＝貼圖，air＝收零件、切塊。每一格參數的意思寫在 docs/howto/models/plane-kit.md。
import { find } from '../../lib/doc.mjs';
import { remake } from '../../lib/far.mjs';
import { Air } from './air.mjs';
import { ready } from './form.mjs';
import { mesh, Part } from './kit.mjs';
import { materials } from './materials.mjs';
import { hull, tails, wings } from './skin.mjs';
import { bombArm, canopy, cowl, engine, gear, prop, rearGear, stubs, tank, trim } from './parts.mjs';
import { cockpit, outside, rearGun } from './seat.mjs';
import { breaks } from './breaks.mjs';
import { textures } from './paint.mjs';

// swap：樣板做不出來的零件，換成那一型自己的函式，例如 { cowl: 我的機首 }；參數與回傳照原本那一個
export async function make(d, plan, swap = {}) {
  const P = ready(plan); const root = find(d, 'LOD0'); clear(root); const back = shape(d, root, P, materials(d, await textures(P), P), swap);
  await distant(d, root, P.far, back);
}
// 只做外形，不畫貼圖、不做遠距層（檢查用這個比較快）
export function shape(d, root, P, M, swap = {}) {
  const use = { cowl, engine, prop, stubs, trim, gear, rearGear, bombArm, canopy, cockpit, outside, rearGun, ...swap }; const A = new Air(P); const { F } = hull(P, M, A); const w = wings(P, M, A, F); tails(P, M, A);
  use.cowl(P, M, A); use.engine(P, M, A); use.prop(P, M, A); use.stubs(P, M, A, F); use.trim(P, M, A, w.W); use.gear(P, M, A, w.W, w.gear); use.rearGear(P, M, A); use.bombArm(P, M, A); use.canopy(P, M, A); use.cockpit(P, M, A, F); use.outside(P, M, A, F); use.rearGun(P, M, A);
  breaks(P, M, A, F, w.W); const back = A.write(d, root);
  if (P.tank) { const part = new Part(); for (const [m, x] of tank(P, M)) part.put(m, x); d.getRoot().listScenes()[0].addChild(d.createNode('part_drop-tank').setMesh(mesh(d, 'part_drop-tank', part)).setExtras({ part: 'drop-tank' })); } return back;
}
// 原檔只留接點（分區、槍口、掛點、眼睛…寫在 patch.json），外形全部重做
function clear(root) {
  const keep = []; for (const n of [...root.listChildren()]) { const hold = (x) => { for (const c of [...x.listChildren()]) hold(c); if (/^(zone|muzzle|station|fire|smoke|blast|leak|eye|cut)_/.test(x.getName())) { keep.push(x); root.addChild(x); } }; hold(n); }
  for (const n of [...root.listChildren()]) if (!keep.includes(n)) { const go = (x) => { x.listChildren().forEach(go); x.dispose(); }; go(n); }
}
// 遠距層由最細那一層減出來。切開的幾塊在 LOD1 也要有（僚機平常畫 LOD1，斷開時要換得過去）：patch.json 的 far 只做整架，所以在這裡做。
// 節點名稱全檔不能重複，只有網格層（〈名字〉_m）可以，所以 LOD1 底下叫 intact_m、body_m…
// back：折翼在 LOD0 是一個關節，不在切塊裡；LOD1 沒有關節，減面以前先補回那一塊
async function distant(d, root, { lods, piece }, back) {
  const scene = d.getRoot().listScenes()[0]; const cuts = root.listChildren().filter((n) => n.getExtras().piece); const held = [];
  for (const n of cuts) { const name = n.getName(); const own = n.getMesh(); const more = back[name] ? mesh(d, `${name}-back`, back[name]) : null; const all = more ? d.createMesh(`${name}-all`) : own; if (more) for (const m of [own, more]) for (const p of m.listPrimitives()) all.addPrimitive(p); n.setMesh(all); const tris = all.listPrimitives().reduce((t, p) => t + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0); n.setExtras({}).setName(`cut-${name}`); await remake(d, [Math.round(tris * piece)], { root: `cut-${name}` }); n.setExtras({ piece: true }).setName(name).setMesh(own); if (more) { all.dispose(); more.listPrimitives().forEach((p) => p.dispose()); more.dispose(); } held.push([name, find(d, 'LOD1').setName(`far-${name}`)]); }
  await remake(d, lods, { one: true }); const L1 = find(d, 'LOD1'); const whole = L1.getMesh(); whole.setName('intact_m'); L1.setMesh(null).addChild(d.createNode('intact_m').setMesh(whole)); for (const [name, n] of held) { scene.removeChild(n); n.getMesh().setName(`${name}_m`); L1.addChild(n.setName(`${name}_m`).setExtras({ piece: true })); }
  // 這時還沒烤接觸陰影與髒污，減面工具會先填滿白色（＝全髒）；拿掉，讓管線對每一層重新烤
  for (const r of scene.listChildren()) if (/^LOD[1-9]$/.test(r.getName())) r.traverse((n) => { for (const p of n.getMesh()?.listPrimitives() || []) p.setAttribute('COLOR_0', null); });
}
