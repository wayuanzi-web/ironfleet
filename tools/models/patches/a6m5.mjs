// 零戰五二型：整架照公有領域的四視圖重做。只留經典版的接點（分區、槍口、掛點、眼睛…寫在 patch.json），外形、座艙、塗裝都由螺旋槳機樣板（plane/）照 a6m5/plan.mjs 的參數算出來。
import { make } from './plane/make.mjs';
import { PLAN } from './a6m5/plan.mjs';
export { make };
export default (d) => make(d, PLAN);
