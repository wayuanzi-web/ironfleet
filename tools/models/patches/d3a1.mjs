// 九九式艦爆一一型：螺旋槳機樣板（plane/）照 d3a1/plan.mjs 算出整架，固定腳換成自己的（d3a1/spat.mjs，尾巴是圓的）。
import { find } from '../lib/doc.mjs';
import { make } from './plane/make.mjs';
import { PLAN } from './d3a1/plan.mjs';
import { spat } from './d3a1/spat.mjs';
export default async (d) => {
  await make(d, PLAN, { gear: spat });
  // 後座機槍的槍口跟著槍轉：接點先擺好、槍後來才做，所以在這裡掛過去
  const gun = find(d, 'rearGun'); const hole = find(d, 'muzzle_rear'); if (hole) { const o = gun.getTranslation(); hole.setTranslation(hole.getTranslation().map((x, i) => x - o[i])); gun.addChild(hole); }
};
