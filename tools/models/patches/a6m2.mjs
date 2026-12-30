// 零戰二一型：螺旋槳機樣板（plane/）照 a6m2/plan.mjs 算出整架；機首下巴、集合排氣管、短砲管、歸航天線環在 a6m2/nose.mjs。
import { make } from './plane/make.mjs';
import { cowl, gear, outside, stubs, trim } from './a6m2/nose.mjs';
import { PLAN } from './a6m2/plan.mjs';
export const SWAP = { cowl, gear, outside, stubs, trim };
export default (d) => make(d, PLAN, SWAP);
