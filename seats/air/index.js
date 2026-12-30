// 飛機座位包的入口：鏡頭、引擎聲、羅盤帶上目標在哪個方位。按鍵與版面在各個 .json。
import { makeCamera } from './camera.js';
/** @typedef {import('../../engine/public.d.ts').SeatApi} SeatApi */
/** @typedef {import('../../engine/public.d.ts').Widget} Widget */
/** 外殼沒給「現在想看哪裡」時：看正前方 */
const AHEAD = { yaw: 0, pitch: 0, held: false, key: null };

/** @type {import('../../engine/public.d.ts').SeatModule} */
export const seat = {
  seat: 'air',
  create(_spec, /** @type {SeatApi & { look?: import('./camera.js').SeatLook }} */ api) {
    const camera = makeCamera(); let me = /** @type {number | null} */ (null), tape = /** @type {Widget | null} */ (null), hum = false;
    return {
      load: async () => {}, onEvent() {}, end() {},
      start(snap) { me = snap.player.unit; tape = api.widget('tape', { marks: [] }); },
      frame(f) {
        me = f.snap.player.unit ?? me; const u = me === null ? undefined : f.snap.units.get(me);
        if (!hum && u) { hum = true; const own = /** @type {{ sound?: string } | undefined} */ (api.setup.tables.units[u.unit]); if (own?.sound) api.sound(own.sound, { follow: u.id, loop: true }); }
        const t = f.snap.player.target, at = t ? f.snap.intel.contacts.find(c => c.unit === t.unit)?.pos : undefined;
        tape?.set({ marks: at && u ? [{ deg: ((Math.atan2(at[0] - u.pos[0], u.pos[2] - at[2]) * 180) / Math.PI + 360) % 360, kind: 'target', blink: false }] : [] });
      },
      camera: f => camera(f, me, api.view, api.look ?? AHEAD),
      dispose() { tape?.remove(); tape = null; },
    };
  },
};
