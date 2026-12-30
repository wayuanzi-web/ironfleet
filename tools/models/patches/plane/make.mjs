// 螺旋槳機樣板：一份參數（plan）→ 整架的 LOD0–3、關節、座艙、切塊、塗裝。加一架只寫參數：
//   import { make } from './plane/make.mjs'; import { PLAN } from './某型/plan.mjs'; export default (d) => make(d, PLAN);
// form＝外形算式，fill＝補參數，skin＝機身與翼，parts＝零件，seat＝座艙，breaks＝斷面，far＝遠距層，paint＝貼圖，air＝收零件、切塊。每一格參數的意思寫在 docs/howto/models/plane-kit.md。
import { find } from '../../lib/doc.mjs';
import { Air } from './air.mjs';
import { ready } from './form.mjs';
import { mesh, Part } from './kit.mjs';
import { materials } from './materials.mjs';
import { hull, tails, wings } from './skin.mjs';
import { bombArm, canopy, cowl, blurDisc, blurTips, engine, gear, prop, rearGear, stubs, tank, trim } from './parts.mjs';
import { cockpit, outside, rearGun } from './seat.mjs';
import { breaks } from './breaks.mjs';
import { distant } from './far.mjs';
import { textures } from './paint.mjs';

// 機身最遠一層：最多多切幾面給標誌、色帶、座艙罩的框；玻璃看起來是暗的（線性色）。那一架要自己的就寫在參數的 far.fine
const FINE = { add: 700, glass: [0.055, 0.068, 0.073] };

// swap：樣板做不出來的零件，換成那一型自己的函式，例如 { cowl: 我的機首 }；參數與回傳照原本那一個
export async function make(d, plan, swap = {}) {
  const P = ready(plan); const root = find(d, 'LOD0'); clear(root); const M = materials(d, await textures(P), P); const { back, rough } = build(d, root, P, M, swap);
  // 折翼在 LOD0 是一個關節，不在切塊裡；LOD1 的塊沒有關節，減面以前先補回那一塊
  // 塊的斷面換成粗版再減，減完換回細的
  const fine = Object.entries(rough()).map(([k, part]) => { const n = find(d, k); const m = n.getMesh(); n.setMesh(mesh(d, k, part)); return [n, m]; });
  await distant(d, root, { fine: FINE, ...P.far }, (k) => (back[k] ? [mesh(d, `${k}-back`, back[k])] : []), (far, name) => { const part = new Part(); for (const t of blurDisc(P, far)) part.put(M.disc, t); for (const [ink, t] of blurTips(P, far)) part.put(M.tips[ink], t); return mesh(d, name, part); });
  for (const [n, m] of fine) { n.getMesh().dispose(); n.setMesh(m); }
}
// 只做外形，不畫貼圖、不做遠距層（檢查用這個比較快）
export const shape = (...a) => build(...a).back;
function build(d, root, P, M, swap = {}) {
  const use = { cowl, engine, prop, stubs, trim, gear, rearGear, bombArm, canopy, cockpit, outside, rearGun, ...swap }; const A = new Air(P); const { F } = hull(P, M, A); const w = wings(P, M, A, F); tails(P, M, A);
  use.cowl(P, M, A); use.engine(P, M, A); use.prop(P, M, A); use.stubs(P, M, A, F); use.trim(P, M, A, w.W); use.gear(P, M, A, w.W, w.gear); use.rearGear(P, M, A); use.bombArm(P, M, A); use.canopy(P, M, A); use.cockpit(P, M, A, F); use.outside(P, M, A, F); use.rearGun(P, M, A);
  breaks(P, M, A, F, w.W); const back = A.write(d, root);
  if (P.tank) { const part = new Part(); for (const [m, x] of tank(P, M)) part.put(m, x); d.getRoot().listScenes()[0].addChild(d.createNode('part_drop-tank').setMesh(mesh(d, 'part_drop-tank', part)).setExtras({ part: 'drop-tank' })); }
  return { back, rough: () => { A.caps = []; breaks(P, M, A, F, w.W, true); return A.pieces(); } };
}
// 原檔只留接點（分區、槍口、掛點、眼睛…寫在 patch.json），外形全部重做
function clear(root) {
  const keep = []; for (const n of [...root.listChildren()]) { const hold = (x) => { for (const c of [...x.listChildren()]) hold(c); if (/^(zone|muzzle|station|fire|smoke|blast|leak|eye|cut)_/.test(x.getName())) { keep.push(x); root.addChild(x); } }; hold(n); }
  for (const n of [...root.listChildren()]) if (!keep.includes(n)) { const go = (x) => { x.listChildren().forEach(go); x.dispose(); }; go(n); }
}
