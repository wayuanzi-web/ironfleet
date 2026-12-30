// 零式水上偵察機：螺旋槳機樣板（plane/）照 e13a/plan.mjs 算出整架；樣板沒有的雙浮筒（e13a/floats.mjs）與第三個位子（e13a/crew.mjs）用換零件的寫法。
import { find } from '../lib/doc.mjs';
import { make } from './plane/make.mjs';
import { cockpit3, outside3 } from './e13a/crew.mjs';
import { floats } from './e13a/floats.mjs';
import { PLAN } from './e13a/plan.mjs';
export const SWAP = { gear: floats, rearGear: () => {}, cockpit: cockpit3, outside: outside3 };
export default async (d) => {
  await make(d, PLAN, SWAP);
  // 後座機槍的槍口跟著槍轉：接點先擺好、槍後來才做，所以在這裡掛過去
  const gun = find(d, 'rearGun'); const hole = find(d, 'muzzle_rear'); if (hole) { const o = gun.getTranslation(); hole.setTranslation(hole.getTranslation().map((x, i) => x - o[i])); gun.addChild(hole); }
};
