// 零戰五二型：整架照公有領域的四視圖重做。只留經典版的接點（分區、槍口、掛點、眼睛…寫在 patch.json），外形、座艙、塗裝都由 a6m5/ 底下的參數算出來。
// plan＝尺寸，skin＝機身與翼，parts＝零件，seat＝座艙，paint＝貼圖，kit＝做外形的工具，air＝收零件、分五塊。
import { find } from '../lib/doc.mjs';
import { remake } from '../lib/far.mjs';
import { PLAN } from './a6m5/plan.mjs';
import { Air } from './a6m5/air.mjs';
import { mesh, Part } from './a6m5/kit.mjs';
import { materials } from './a6m5/materials.mjs';
import { hull, tails, wings } from './a6m5/skin.mjs';
import { canopy, cowl, engine, gear, prop, rearGear, stubs, tank, trim } from './a6m5/parts.mjs';
import { cockpit, outside } from './a6m5/seat.mjs';
import { breaks } from './a6m5/breaks.mjs';
import { textures } from './a6m5/paint.mjs';
// 別的零戰型號拿自己的一份參數來叫 make 就好
export default (d) => make(d, PLAN);
export async function make(d, P) {
  const root = find(d, 'LOD0'); const keep = []; for (const n of [...root.listChildren()]) { const hold = (x) => { for (const c of [...x.listChildren()]) hold(c); if (/^(zone|muzzle|station|fire|smoke|blast|leak|eye|cut)_/.test(x.getName())) { keep.push(x); root.addChild(x); } }; hold(n); }
  for (const n of [...root.listChildren()]) if (!keep.includes(n)) { const go = (x) => { x.listChildren().forEach(go); x.dispose(); }; go(n); }
  const M = materials(d, await textures(P)); const A = new Air(P); const { F } = hull(P, M, A); const w = wings(P, M, A, F); const t = tails(P, M, A, F);
  cowl(P, M, A); engine(P, M, A); prop(P, M, A); stubs(P, M, A, F); trim(P, M, A, w.W, F, t.B); gear(P, M, A, w.W, w.gear); rearGear(P, M, A); canopy(P, M, A); cockpit(P, M, A, F); outside(P, M, A, F);
  breaks(P, M, A, F, w.W); A.write(d, root); const part = new Part(); for (const [m, x] of tank(M)) part.put(m, x); d.getRoot().listScenes()[0].addChild(d.createNode('part_drop-tank').setMesh(mesh(d, 'part_drop-tank', part)).setExtras({ part: 'drop-tank' }));
  await distant(d, root, P.far);
}
// 遠距層由最細那一層減出來。切開的五塊在 LOD1 也要有（僚機平常畫 LOD1，斷開時要換得過去）：patch.json 的 far 只做整架，所以在這裡做。
// 節點名稱全檔不能重複，只有網格層（〈名字〉_m）可以，所以 LOD1 底下叫 intact_m、body_m…
async function distant(d, root, { lods, piece }) {
  const scene = d.getRoot().listScenes()[0]; const cuts = root.listChildren().filter((n) => n.getExtras().piece); const held = [];
  for (const n of cuts) { const name = n.getName(); const tris = n.getMesh().listPrimitives().reduce((t, p) => t + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0); n.setExtras({}).setName(`cut-${name}`); await remake(d, [Math.round(tris * piece)], { root: `cut-${name}` }); n.setExtras({ piece: true }).setName(name); held.push([name, find(d, 'LOD1').setName(`far-${name}`)]); }
  await remake(d, lods, { one: true }); const L1 = find(d, 'LOD1'); const whole = L1.getMesh(); whole.setName('intact_m'); L1.setMesh(null).addChild(d.createNode('intact_m').setMesh(whole)); for (const [name, n] of held) { scene.removeChild(n); n.getMesh().setName(`${name}_m`); L1.addChild(n.setName(`${name}_m`).setExtras({ piece: true })); }
  // 這時還沒烤接觸陰影與髒污，減面工具會先填滿白色（＝全髒）；拿掉，讓管線對每一層重新烤
  for (const r of scene.listChildren()) if (/^LOD[1-9]$/.test(r.getName())) r.traverse((n) => { for (const p of n.getMesh()?.listPrimitives() || []) p.setAttribute('COLOR_0', null); });
}
