// 看條件樹的小工具：拆成一條一條、要不要守到收場、有沒有時間保底。
import { CONDITIONS } from './tables/index.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const partsOf = (c) => c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null);
export const nameOf = (c) => Object.keys(c)[0];
export const argsOf = (c) => { const a = c[nameOf(c)]; return isObj(a) ? a : {}; };
/** 條件樹裡的每一條（拆開 all、any、of、not） */
export function leaves(c, out = []) {
  if (!isObj(c)) return out;
  const l = partsOf(c);
  if (Array.isArray(l)) for (const x of l) leaves(x, out); else if (c.not) leaves(c.not, out); else out.push(c);
  return out;
}
/** 要不要守到收場才算數：現在成立，等一下還可能變壞 */
export function guarded(c) {
  if (!isObj(c)) return false;
  const l = partsOf(c);
  if (Array.isArray(l)) return l.some(guarded);
  if (c.not) return true;
  const a = argsOf(c);
  const most = ('atMost' in a || 'atMostFrac' in a || 'maxRun' in a) && !('atLeast' in a || 'atLeastFrac' in a);
  const { hold } = CONDITIONS[nameOf(c)] ?? {};
  return hold === 'yes' || (hold === 'atMost' && most);
}
/** 收場有沒有時間保底：最外層就是 {"t": 秒}，或放在最外層的 any 裡。從某件事起算的不算 */
export const timed = (c) => isObj(c) && ('t' in c ? typeof c.t === 'number' || !c.t?.after : Array.isArray(c.any) && c.any.some(timed));
/** 只知道選過什麼時成不成立；不知道是 null */
export function maybe(c, chose) {
  if (!isObj(c)) return true;
  if (c.not) { const v = maybe(c.not, chose); return v === null ? null : !v; }
  for (const [k, stop] of [['all', false], ['any', true]]) if (c[k]) {
    const v = c[k].map((x) => maybe(x, chose));
    return v.includes(stop) ? stop : v.includes(null) ? null : !stop;
  }
  return c.chose ? chose[c.chose.choice] === c.chose.option : null;
}
