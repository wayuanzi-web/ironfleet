// 打飛著的彈（攔截）：機砲、高射砲的彈和「有耐久」的彈（武器檔 `fuzeSpec.hp`）比有沒有碰到、扣多少。
// 誰能開火、看不看得到，和打單位走同一條路：情報裡有那一筆才射得出去。這裡只管射出去以後真的碰到誰，敵我同一套，不擲骰子。
/** @typedef {import('./shots.js').Shot} Shot */
/** @typedef {import('./shots.js').Touch} Touch */
/** 子彈離飛著的彈幾公尺內算打中；一枚代表好幾發的，掃到的面積跟著發數大（半徑乘發數的平方根）〔預設值〕 */
export const TOUCH_M = 1.5;
/** 射出去的這一枚有多耐打；`null`＝打不掉 @param {any} w 武器檔 @returns {number | null} */
export const toughness = w => w.fuzeSpec?.hp || null;

/** 這一步之內兩枚彈最早什麼時候近到 `r` 公尺；沒有是 -1 @param {Shot} a @param {Shot} b @param {number} r @param {number} end 只看到這一刻 */
export function meet(a, b, r, end) {
  const x = a.prev[0] - b.prev[0], y = a.prev[1] - b.prev[1], z = a.prev[2] - b.prev[2], u = a.pos[0] - b.pos[0] - x, v = a.pos[1] - b.pos[1] - y, w = a.pos[2] - b.pos[2] - z;
  const c = x * x + y * y + z * z - r * r; if (c <= 0) return 0; const m = u * u + v * v + w * w, h = x * u + y * v + z * w; if (h >= 0 || m < 1e-12) return -1;
  const d = h * h - m * c; if (d < 0) return -1; const t = (-h - Math.sqrt(d)) / m; return t <= end ? t : -1;
}

/**
 * @param {{ live: () => Shot[], hostile: (a: string, b: string) => boolean, down: (s: Shot, by: Shot, tau: number, at: number[]) => void }} x `down`＝被打掉了
 */
export function openParry({ live, hostile, down }) {
  const prey = /** @type {Shot[]} */ ([]);
  /** 扣一枚的耐久 @param {Shot} m @param {Shot} by @param {number} amount @param {number} tau @param {number[]} at */
  function hurt(m, by, amount, tau, at) { if (!(amount > 0) || m.hp === null || m.hp <= 0) return; m.hp = Math.max(0, m.hp - amount); if (m.hp <= 0) { m.on = false; down(m, by, tau, at); } }
  return {
    /** 全部的彈這一步都飛完了：哪幾發子彈先碰到飛著的彈，把那一筆換上去 @param {Touch[]} touches @param {number} step */
    find(touches, step) {
      prey.length = 0; for (const s of live()) if (s.hp !== null) prey.push(s); if (!prey.length) return;
      const all = live(), n = prey.length, far = TOUCH_M * 3 + 40;
      for (let j = 0; j < all.length; j++) {
        const s = all[j]; if (s.cls !== 'gun' && s.cls !== 'flak' || s.born === step) continue; const px = s.pos[0], pz = s.pos[2]; let had = -1, tau = 1, best = null;
        for (let i = 0; i < n; i++) {
          const m = prey[i], dx = px - m.pos[0], dz = pz - m.pos[2]; if (dx > far || dx < -far || dz > far || dz < -far || !hostile(s.side, m.side)) continue;
          if (had < 0) { had = s.on ? touches.length : touches.findIndex(t => t.shot === s); tau = touches[had]?.tau ?? 1; }
          const mine = m.on ? 1 : touches.find(t => t.shot === m)?.tau ?? 1, t = meet(s, m, TOUCH_M * Math.sqrt(s.rounds), Math.min(tau, mine)); if (t < 0 || (best && t >= tau)) continue; tau = t; best = m;
        }
        if (!best) continue; s.on = false;
        touches[had] = { shot: s, unit: 0, prey: best.id, tau, local: [0, 0, 0], normal: [0, 1, 0], at: [0, 1, 2].map(i => s.prev[i] + (s.pos[i] - s.prev[i]) * tau), into: 'shot' };
      }
    },
    /** 子彈打中飛著的彈 @param {Touch} t @param {number} power 扣多少，幾發已經乘進去 */
    hit(t, power) { const m = live().find(s => s.id === t.prey); if (m) hurt(m, t.shot, power, t.tau, t.at); },
    /** 在空中炸開，波及半徑內飛著的彈；和分區挨爆炸同一條曲線 @param {Shot} s @param {number[]} at @param {number} tau @param {number} power @param {number} radius */
    burst(s, at, tau, power, radius) {
      if (s.cls !== 'gun' && s.cls !== 'flak') return;
      for (const m of live()) {
        if (m.hp === null || m.hp <= 0 || !hostile(s.side, m.side)) continue; let d = 0; for (let i = 0; i < 3; i++) d += (m.prev[i] + (m.pos[i] - m.prev[i]) * tau - at[i]) ** 2;
        if (d < radius * radius) hurt(m, s, power * (1 - d / (radius * radius)), tau, at);
      }
    },
  };
}
