// 手機震動。種類固定這幾種，長短只寫在這裡；iPhone 的瀏覽器不支援，所以震動永遠只是附加。
/** 毫秒：震、停、震… */
export const BUZZ = { press: [8], long: [18], deny: [12, 40, 12], hit: [25], hurt: [60], alarm: [40, 60, 40], big: [80, 40, 120] };
/** @typedef {keyof typeof BUZZ} Buzz */
/** @param {() => boolean} on 設定開著嗎 @param {{vibrate?: (p: number[]) => boolean}} [nav] */
export function makeHaptic(on, nav = globalThis.navigator) {
  let last = -Infinity;
  return {
    supported: typeof nav?.vibrate === 'function',
    /** @param {Buzz} kind @param {number} t 秒；太密的不震 */
    buzz(kind, t) {
      if (!on() || typeof nav?.vibrate !== 'function' || t - last < 0.05) return false;
      last = t;
      return nav.vibrate([...BUZZ[kind]]);
    },
  };
}
