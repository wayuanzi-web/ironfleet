// 自動飛：在場子上空來回飛，鍵一直按著。玩家不用操作，每一次跑的都差不多。不在頁面裡也能用（../stress.test.mjs）。
/** 每一段飛多高；沒寫的 450 公尺 @type {Record<string, number>} */
export const LOW = { harbor: 200, landing: 250 };
/** @param {{ low?: number }} [o] `low`＝保持多高，公尺 */
export function makePilot({ low = 450 } = {}) {
  let n = 0, out = false, held = -1;
  return {
    /** 每 0.25 秒叫一次 @param {import('../../../engine/public.d.ts').BattlePort} b */
    turn(b) {
      const s = b.snapshot(), p = s.player, me = p.unit === null ? null : s.units.get(p.unit); n++;
      if (!me) { held = -1; return; }
      const act = (/** @type {string} */ a, /** @type {any} */ v, /** @type {true} */ up) => b.act(/** @type {any} */ (a), v, up);
      if (held !== me.id || n % 40 === 0) { act('fire.main', undefined, true); b.act('fire.main'); b.act('power.up', 1); held = me.id; } // 一直按著；十秒放開一次再按。油門推到底，不然轉幾圈就失速
      const foe = p.target?.unit ? s.units.get(p.target.unit) : null; if (!foe || n % 16 === 0) b.act('target.next'); b.act('drop.main');
      // 朝場子中間飛、飛過去、出去三公里再回頭：大半時間看得到最多東西
      let x = 0, z = 0, k = 0; for (const u of s.units.values()) if (u.life === 'ok' && u.pos[1] < 60) { x += u.pos[0]; z += u.pos[2]; k++; } const to = [x / (k || 1) - me.pos[0], z / (k || 1) - me.pos[2]], far = Math.hypot(...to); if (far < 500) out = true; else if (far > 3000) out = false;
      const sag = me.pos[1] < low * 0.7; // 急轉會掉高度：太低就先擺平拉起來再轉
      const v = out || sag ? [me.vel[0], me.vel[2]] : to, l = Math.hypot(...v) || 1, y = sag ? 0.35 : Math.max(-0.12, Math.min(0.3, (low - me.pos[1]) / 600)), f = Math.sqrt(1 - y * y);
      b.act('steer', /** @type {any} */ ({ as: 'circle', x: 0, y: 0, dir: [v[0] / l * f, y, v[1] / l * f] }));
    },
  };
}
