// 九七式艦攻三號：螺旋槳機樣板（plane/）照 b5n2/plan.mjs 算出整架；第三個位子借零式水偵的（e13a/crew.mjs），魚雷架是自己的（b5n2/rack.mjs）。
import { find } from '../lib/doc.mjs';
import { cockpit3, outside3 } from './e13a/crew.mjs';
import { make } from './plane/make.mjs';
import { PLAN } from './b5n2/plan.mjs';
import { rack } from './b5n2/rack.mjs';
export default async (d) => {
  await make(d, PLAN, { cockpit: cockpit3, outside: outside3, bombArm: rack });
  // 左翼少折幾度，疊在右翼上面。樣板的折角左右一樣，所以做完再改
  const left = find(d, 'foldL'); left.setExtras({ ...left.getExtras(), min: -PLAN.foldL });
  // 後座機槍的槍口跟著槍轉：接點先擺好、槍後來才做，所以在這裡掛過去
  const gun = find(d, 'rearGun'); const hole = find(d, 'muzzle_rear'); if (hole) { const o = gun.getTranslation(); hole.setTranslation(hole.getTranslation().map((x, i) => x - o[i])); gun.addChild(hole); }
};
