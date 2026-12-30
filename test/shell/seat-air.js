// 座位包的替身：後上方跟著、座艙、看目標、看後面。照公開接口寫，真的在 `seats/air/`（1-8b、1-8c）。
/** 往前看的一點角度，機身才不會擋住準星 */
const BACK = 26, UP = 5.2;
/** 座艙裡頭稍微低一點、看寬一點，儀表板才進得了橫的畫面（弧度） */
const LOWER = 0.16;
/** @type {import('../../engine/public.d.ts').SeatModule} */
export const air = {
  seat: 'air',
  create(_spec, api) {
    let me = /** @type {number | null} */ (null), pitch = 0, tape = /** @type {import('../../engine/public.d.ts').Widget | null} */ (null), hum = false;
    const angle = (/** @type {readonly number[]} */ v) => ({ yaw: Math.atan2(v[0], -v[2]), pitch: Math.asin(Math.max(-1, Math.min(1, v[1] / (Math.hypot(v[0], v[1], v[2]) || 1)))) });
    return {
      load: async () => {}, start(snap) { me = snap.player.unit; tape = api.widget('tape', { marks: [] }); }, onEvent() {}, end() {}, dispose() { tape?.remove(); },
      frame(f) {
        me = f.snap.player.unit ?? me; if (!hum && me !== null) { hum = true; api.sound('engine-jet', { follow: me, loop: true }); }
        const t = f.snap.player.target, u = me === null ? null : f.snap.units.get(me), at = t && f.snap.intel.contacts.find((c) => c.unit === t.unit)?.pos;
        tape?.set({ marks: at && u ? [{ deg: ((Math.atan2(at[0] - u.pos[0], u.pos[2] - at[2]) * 180) / Math.PI + 360) % 360, kind: 'target', blink: false }] : [] });
      },
      camera(f) {
        const u = me === null ? undefined : f.snap.units.get(me), { yaw, pitch: tilt, held, key } = api.look; if (!u) return { mode: 'orbit', on: { at: [0, 200, 0] }, offset: [0, 10, 90], look: { yaw: 0, pitch: -0.2 }, up: 'world', fovDeg: 75, lagSec: 0 };
        if (api.view === 'cockpit') return { mode: 'cockpit', on: { unit: u.id, node: 'eye_pilot' }, offset: [0, 0, 0], look: { yaw: yaw + (key === 'aft' ? Math.PI : 0), pitch: tilt - LOWER }, up: 'body', fovDeg: 100, lagSec: 0 };
        const V = Math.hypot(...u.vel) || 1, own = angle(u.vel); pitch += (own.pitch - pitch) * (1 - Math.exp(-4 * f.dt));
        const t = f.snap.player.target, to = t && f.snap.intel.contacts.find((c) => c.unit === t.unit)?.pos, side = to && key === 'target' ? angle([to[0] - u.pos[0], to[1] - u.pos[1], to[2] - u.pos[2]]) : null;
        const turn = side ? Math.atan2(Math.sin(side.yaw - own.yaw), Math.cos(side.yaw - own.yaw)) : key === 'aft' ? Math.PI : key === 'port' ? -Math.PI / 2 : key === 'starboard' ? Math.PI / 2 : yaw;
        return { mode: 'chase', on: { unit: u.id }, offset: [0, UP, BACK + 3 * Math.min(1, Math.max(0, (V - 150) / 250))], look: { yaw: turn, pitch: side ? side.pitch - 0.1 : Math.max(-1.3, Math.min(1.3, held ? tilt : pitch)) }, up: 'world', fovDeg: 88 + 8 * Math.min(1, Math.max(0, (V - 200) / 200)), lagSec: 0.35 };
      },
    };
  },
};
