// 零戰五二型：整架照公有領域的四視圖重做。只留經典版的接點（分區、槍口、掛點、眼睛…寫在 patch.json），外形、座艙、塗裝都由 a6m5/ 底下的參數算出來。
// plan＝尺寸，skin＝機身與翼，parts＝零件，seat＝座艙，paint＝貼圖，kit＝做外形的工具，air＝收零件、分五塊。
import { find } from '../lib/doc.mjs';
import { ATLAS, PLAN } from './a6m5/plan.mjs';
import { Air } from './a6m5/air.mjs';
import { mesh, Part } from './a6m5/kit.mjs';
import { materials } from './a6m5/materials.mjs';
import { hull, tails, wings } from './a6m5/skin.mjs';
import { canopy, cowl, engine, gear, prop, rearGear, stubs, tank, trim } from './a6m5/parts.mjs';
import { cockpit, outside } from './a6m5/seat.mjs';
import { breaks } from './a6m5/breaks.mjs';
import { textures } from './a6m5/paint.mjs';
export default async function (d) {
  const P = PLAN; const root = find(d, 'LOD0'); const keep = []; for (const n of [...root.listChildren()]) { const hold = (x) => { for (const c of [...x.listChildren()]) hold(c); if (/^(zone|muzzle|station|fire|smoke|blast|leak|eye|cut)_/.test(x.getName())) { keep.push(x); root.addChild(x); } }; hold(n); }
  for (const n of [...root.listChildren()]) if (!keep.includes(n)) { const go = (x) => { x.listChildren().forEach(go); x.dispose(); }; go(n); }
  const M = materials(d, await textures(P)); const A = new Air(P); const { F } = hull(P, M, A); const w = wings(P, M, A, F); const t = tails(P, M, A, F);
  cowl(P, M, A); engine(P, M, A); prop(P, M, A); stubs(P, M, A, F); trim(P, M, A, w.W, F, t.B); gear(P, M, A, w.W, w.gear); rearGear(P, M, A); canopy(P, M, A); cockpit(P, M, A, F); outside(P, M, A, F);
  breaks(P, M, A, F, w.W); A.write(d, root); const part = new Part(); for (const [m, x] of tank(M)) part.put(m, x); d.getRoot().listScenes()[0].addChild(d.createNode('part_drop-tank').setMesh(mesh(d, 'part_drop-tank', part)).setExtras({ part: 'drop-tank' }));
  void ATLAS;
}
