// 飛機座位的鏡頭：座艙與後上方。只算想看哪裡，不直接動鏡頭；眼睛在哪由模型的接點決定。
/** @typedef {import('../../engine/public.d.ts').CameraIntent} CameraIntent */
/** @typedef {import('../../engine/public.d.ts').FrameInfo} FrameInfo */
/** 玩家現在想看哪裡：拖畫面的偏角（弧度）與按著哪一個「看」的鍵 @typedef {{ yaw: number, pitch: number, held: boolean, key: string | null }} SeatLook */
/** 座艙裡頭低 9 度、橫的看寬 100 度：平視、看得窄的話，儀表板在畫面外 */
export const LOWER = 9 * Math.PI / 180, WIDE = 100;
/** 後上方：離飛機多遠、多高（公尺）、看多寬（度）；飛得快就退後一點、看寬一點 */
const BACK = 26, UP = 5.2, FOV = 88;
/** 機鼻朝下看目標時，讓目標在畫面偏上一點（弧度） */
const ABOVE = 0.1;
/** 上下最多看到幾弧度 */
const STEEP = 1.3;
const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => Math.min(b, Math.max(a, v)), part = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => clamp((v - a) / (b - a), 0, 1);
/** 一個方向的航向與仰角 @param {ArrayLike<number>} v */
const angle = v => ({ yaw: Math.atan2(v[0], -v[2]), pitch: Math.asin(clamp(v[1] / (Math.hypot(v[0], v[1], v[2]) || 1), -1, 1)) });
const SIDE = /** @type {Record<string, number>} */ ({ aft: Math.PI, port: -Math.PI / 2, starboard: Math.PI / 2 });

/** 一個座位一份；上下跟得慢一點，畫面才不會跟著機頭抖 */
export function makeCamera() {
  let tilt = 0;
  /** @param {FrameInfo} f @param {number | null} me 坐在哪一架 @param {string} view @param {SeatLook} look @returns {CameraIntent} */
  return (f, me, view, look) => {
    const u = me === null ? undefined : f.snap.units.get(/** @type {any} */ (me)), side = SIDE[look.key ?? ''];
    if (!u) return { mode: 'orbit', on: { at: [0, 200, 0] }, offset: [0, 10, 90], look: { yaw: 0, pitch: -0.2 }, up: 'world', fovDeg: 75, lagSec: 0 };
    if (view === 'cockpit') return { mode: 'cockpit', on: { unit: u.id, node: 'eye_pilot' }, offset: [0, 0, 0], look: { yaw: look.yaw + (side ?? 0), pitch: look.pitch - LOWER }, up: 'body', fovDeg: WIDE, lagSec: 0 };
    const V = Math.hypot(u.vel[0], u.vel[1], u.vel[2]), own = angle(u.vel); tilt += (own.pitch - tilt) * (1 - Math.exp(-4 * f.dt));
    const t = look.key === 'target' ? f.snap.player.target : null, at = t && f.snap.intel.contacts.find(c => c.unit === t.unit)?.pos, to = at ? angle([at[0] - u.pos[0], at[1] - u.pos[1], at[2] - u.pos[2]]) : null;
    const yaw = to ? Math.atan2(Math.sin(to.yaw - own.yaw), Math.cos(to.yaw - own.yaw)) : side ?? look.yaw;
    return { mode: 'chase', on: { unit: u.id }, offset: [0, UP, BACK + 3 * part(V, 150, 400)], look: { yaw, pitch: to ? to.pitch - ABOVE : clamp(look.held ? look.pitch : tilt, -STEEP, STEEP) }, up: 'world', fovDeg: FOV + 8 * part(V, 200, 400), lagSec: 0.35 };
  };
}
