// 只聽、不畫：真的底座聲音＋特效的聲音。試聽頁、瀏覽器測試、錄一段試聽檔共用這一份。
import { makeSound } from '../../engine/base/sound/index.js';
import { RECIPES } from '../../engine/fx/index.js';
import { makeEars, makeWarm } from '../../engine/fx/audio/ears.js';
import { measure } from '../../engine/fx/director/size.js';
const AIR = { x: 0, y: 0, z: 0 };
/** @param {{ table: any, scale: any, volume?: any, context?: () => BaseAudioContext, clock?: () => number, shake?: any, buzz?: any, tier?: string }} o 鏡頭固定在原點，東西放在正前方幾公尺 */
export function listen(o) {
  const sound = makeSound({ ledger: { add: () => () => {}, total: 0, limit: 1, room: () => true, idle: () => true, onPressure() {} }, recipes: RECIPES, tier: o.tier ?? 'auto', volume: o.volume, get: async () => new ArrayBuffer(0), context: o.context, clock: o.clock });
  const ears = makeEars({ sound, shake: o.shake, buzz: o.buzz, scale: o.scale, voices: 32, buzzOn: () => true, marks: () => true }); let t = 0;
  return {
    sound, ears, warm: makeWarm(sound), get t() { return t; },
    /** 在前方 `d` 公尺演一個效果的聲音；`dose` 和事件的物理量同名；回傳幾秒後聽得到 */
    boom(id, d, dose, { wet = false, side = 0, hand = false } = {}) {
      const spec = o.table[id], z = measure(spec, dose, o.scale), sea = dose.medium === 'surface' || dose.medium === 'under', at = [d * Math.sin(side), 0, -d * Math.cos(side)];
      ears.add({ t, at, own: false, hand, prio: spec.priority, gain: 1, pitch: 1, ballM: spec.shake ? z.ballM : 0, noise: { name: spec.sound, S: z.S, wet: sea, sunk: dose.medium === 'under', air: dose.medium === 'air', mat: dose.mat, plumeM: z.plumeM, waitSec: z.waitSec, periodSec: z.periodSec } });
      return d / (wet ? o.scale.hear.waterMps : o.scale.soundMps);
    },
    /** 往前走一格；`wet`＝聽的人在水下 */
    frame(dt, wet = false) { t += dt; ears.frame({ now: t, dt, ear: [0, 0, 0], water: wet, rate: 1 }); sound.frame({ cam: { pos: [0, 0, 0], rot: [0, 0, 0, 1], fovDeg: 60, medium: wet ? 'water' : 'air', nearM: 1, farM: 1 }, t, rate: 1, own: null, dt, where: () => AIR }); },
  };
}
/** 不等真的時間，直接算出一段波形。`script`＝[第幾秒, 做什麼(L)] 的清單 @param {any} o @param {number} sec @param {[number, (L: ReturnType<typeof listen>) => void][]} script @param {(t: number) => boolean} [wet] */
export async function render(o, sec, script, wet = () => false) {
  const ctx = new OfflineAudioContext(2, Math.round(sec * 44100), 44100); let now = 0; const L = listen({ ...o, context: () => ctx, clock: () => now }), todo = [...script].sort((a, b) => a[0] - b[0]);
  while (now < sec) { while (todo.length && todo[0][0] <= now + 1e-9) /** @type {any} */ (todo.shift())[1](L); now += 1 / 60; L.frame(1 / 60, wet(now)); }
  const buf = await ctx.startRendering(); return [buf.getChannelData(0), buf.getChannelData(1)];
}
