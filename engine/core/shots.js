// 飛行中的彈：分類的池、同時在飛的名額、配對命中。彈怎麼飛、打到算多少由武器模組給；這裡只管有幾枚、這一步碰到誰、哪一刻碰到。
import { sweep, dist, flat, clamp, wrap, bearing, toHull, unturn } from './geom.js';
import { firstZone } from './damage.js';
/** 武器類別 → 用哪一個池 @type {Record<string, string>} */
export const POOL = { gun: 'bullet', flak: 'bullet', shell: 'shell', missile: 'missile', rocket: 'missile', bomb: 'bomb', torpedo: 'torpedo', depth: 'depth', store: 'bomb' };
/** 玩家同時在飛的名額看哪一格 @type {Record<string, 'missile' | 'bomb' | 'torpedo'>} */
export const INFLIGHT = { missile: 'missile', rocket: 'missile', bomb: 'bomb', torpedo: 'torpedo' };
/** 重武器：機槍機砲以外的 @param {string} cls */
export const heavy = cls => cls !== 'gun' && cls !== 'flak' && cls !== 'store';
const FOR_PLAYER = 0.25;

const blank = () => ({
  id: 0, weapon: '', cls: '', by: 0, side: '', credit: 0, mine: false, hand: false, target: 0, part: '', store: '',
  pos: [0, 0, 0], prev: [0, 0, 0], vel: [0, 0, 0], born: 0, dies: 0, on: false, /** 已經飛了幾公尺；查穿深用 */ run: 0,
  /** 離沒打中的敵人最近幾公尺，落空事件用 */ near: Infinity, passed: /** @type {number[]} */ ([]),
  rel: { step: 0, rangeM: 0, aboveM: 0, aspectDeg: 0, pass: 0, salvo: 0, clean: true, aim: /** @type {'eye' | 'radar'} */ ('eye'), altM: 0, diveDeg: 0 },
  /** 投射那一刻其他的事，只給條件的篩選看 */ ext: { of: /** @type {number[]} */ ([]), pincer: false, speed: 0, afloat: false },
  /** 武器模組自己的狀態（導引頭） */ seek: /** @type {any} */ (null), /** 會追的彈以為目標在哪；不會追的是 null */ mark: /** @type {import('./intel.js').Mark | null} */ (null),
  /** 追的是哪一枚飛著的彈；追單位的是 0，看 `target` */ prey: 0, /** 還剩幾點耐久，打不掉的是 null（`parry.js`） */ hp: /** @type {number | null} */ (null), /** 這一枚代表幾發 */ rounds: 1, /** 跟丟了：自己的導引頭看不到、情報也過期了。之後不會再認出原來那一個 */ lost: false,
  /** 被哪一枚誘餌騙走；沒有是 0 */ bait: 0, /** 已經擲過的是哪幾組誘餌，一組只擲一次 */ tried: /** @type {number[]} */ ([]),
});
/** @typedef {ReturnType<typeof blank>} Shot */
/** 武器拿到的那一枚：怎麼飛要用的。射誰、從哪個角度射、離誰多近、是不是玩家打的都只留在核心，不給武器看。`pos` `vel` `dies` `seek` `on` 可以改 @typedef {Pick<Shot, 'id' | 'weapon' | 'cls' | 'by' | 'side' | 'part' | 'store' | 'born' | 'run' | 'pos' | 'prev' | 'vel' | 'dies' | 'seek' | 'on'>} Round */
/** 借給武器的那一份，只有一個、每次重填。`lend` 拿給武器之前叫，`back` 武器改完之後叫 */
export function lender() {
  const r = /** @type {Round} */ ({ id: 0, weapon: '', cls: '', by: 0, side: '', part: '', store: '', born: 0, run: 0, pos: [], prev: [], vel: [], dies: 0, seek: null, on: false });
  return {
    /** @param {Shot} s */ lend(s) { r.id = s.id; r.weapon = s.weapon; r.cls = s.cls; r.by = s.by; r.side = s.side; r.part = s.part; r.store = s.store; r.born = s.born; r.run = s.run; r.pos = s.pos; r.prev = s.prev; r.vel = s.vel; r.dies = s.dies; r.seek = s.seek; r.on = s.on; return r; },
    /** @param {Shot} s */ back(s) { s.pos = r.pos; s.vel = r.vel; s.dies = r.dies; s.seek = r.seek; s.on = r.on; },
  };
}
/** 這一步碰到的一筆；`into: 'shot'`＝打中飛著的彈，`prey` 是那一枚的編號 @typedef {{ shot: Shot, unit: number, tau: number, local: number[], normal: number[], at: number[], into: 'unit' | 'sea' | 'ground' | 'time' | 'shot', prey?: number }} Touch */

/** @param {{ live: Shot[] }} S @param {Record<string, number>} max @param {import('../public.d.ts').SlotCounts['inflight']} inflight */
export function magazine(S, max, inflight) {
  /** @type {Shot[]} */ const free = [];
  const n = /** @type {Record<string, number>} */ ({}), mine = /** @type {Record<string, number>} */ ({}), out = { tau: 0, local: [0, 0, 0], normal: [0, 0, 0] }, end = [0, 0, 0], ray = { t: 0, normal: [0, 0, 0] };
  /** 進了外框以後，這一步之內有沒有真的碰到哪一區；桅杆旁邊的空氣不算船。碰到就把 `out` 換成那一點、那一面 @param {Shot} s @param {any} b @param {readonly any[]} zones */
  function solid(s, b, zones) {
    unturn(b.rot, s.pos[0] - b.pos[0], s.pos[1] - b.pos[1], s.pos[2] - b.pos[2], end); const l = out.local, d = [end[0] - l[0], end[1] - l[1], end[2] - l[2]], m = Math.hypot(d[0], d[1], d[2]); if (m < 1e-9) return false; for (let i = 0; i < 3; i++) d[i] /= m;
    if (firstZone(zones, l, d, m, b.box.hi[0], ray) < 0) return false; out.tau += (1 - out.tau) * ray.t / m; for (let i = 0; i < 3; i++) { out.local[i] = l[i] + d[i] * ray.t; out.normal[i] = ray.normal[i]; } return true;
  }
  for (const s of S.live) { n[POOL[s.cls]] = (n[POOL[s.cls]] ?? 0) + 1; if (s.mine) mine[INFLIGHT[s.cls]] = (mine[INFLIGHT[s.cls]] ?? 0) + 1; }
  return {
    /** 有沒有空位：`inflight-full`＝玩家自己的滿了，`pool-full`＝全場的滿了。最後四分之一只留給玩家 @param {string} cls @param {boolean} my */
    why(cls, my) {
      const k = INFLIGHT[cls]; if (my && k && (mine[k] ?? 0) >= inflight[k]) return 'inflight-full';
      return (n[POOL[cls]] ?? 0) >= max[POOL[cls]] * (my ? 1 : 1 - FOR_PLAYER) ? 'pool-full' : '';
    },
    /** 拿一枚空的，填好編號 @param {number} id @param {string} cls @param {boolean} my @returns {Shot} */
    take(id, cls, my) {
      const s = free.pop() ?? blank(); s.id = id; s.cls = cls; s.mine = my; s.near = Infinity; s.run = 0; s.passed.length = 0; s.seek = null; s.mark = null; s.prey = 0; s.hp = null; s.rounds = 1; s.lost = false; s.bait = 0; s.tried.length = 0; s.on = true; s.pos.fill(0); s.prev.fill(0); s.vel.fill(0);
      n[POOL[cls]] = (n[POOL[cls]] ?? 0) + 1; if (my && INFLIGHT[cls]) mine[INFLIGHT[cls]] = (mine[INFLIGHT[cls]] ?? 0) + 1;
      S.live.push(s); return s;
    },
    /** 收掉已經用完的 */
    sweepUp() {
      let k = 0; for (const s of S.live) { if (s.on) { S.live[k++] = s; continue; } n[POOL[s.cls]]--; if (s.mine && INFLIGHT[s.cls]) mine[INFLIGHT[s.cls]]--; free.push(s); }
      S.live.length = k;
    },
    /** 玩家打出去、還沒落地的有幾枚；`cls` 沒寫＝全部 @param {string} [cls] */
    mine(cls) { let c = 0; for (const s of S.live) if (s.on && s.mine && (!cls || s.cls === cls)) c++; return c; },
    /**
     * 這一枚這一步碰到誰、地面還是海面；都沒有回 null。`near`＝經過誰旁邊 50 公尺內（被開火的判定）
     * @param {Shot} s @param {readonly import('./roster.js').Unit[]} units @param {import('../public.d.ts').World} world @param {(s: Shot, u: import('./roster.js').Unit) => void} near @param {{ hit: boolean, t: number, prop: number }} ray @param {(u: import('./roster.js').Unit) => readonly any[] | null} [body] 照分區的形狀判的，回分區；回 null＝外框就算
     * @returns {Touch | null}
     */
    touch(s, units, world, near, ray, body) {
      let best = /** @type {Touch | null} */ (null); const step = dist(s.pos, s.prev);
      for (const u of units) {
        if (!u.entered || u.left !== null || u.id === s.by || u.body.rest === 'settled') continue;
        const b = u.body, r = b.reach + step + 50 + Math.abs(b.pos[0] - b.prevPos[0]) + Math.abs(b.pos[1] - b.prevPos[1]) + Math.abs(b.pos[2] - b.prevPos[2]), dx = s.pos[0] - b.pos[0], dz = s.pos[2] - b.pos[2]; if (dx > r || dx < -r || dz > r || dz < -r) continue;
        const dy = s.pos[1] - b.pos[1]; if (dx * dx + dy * dy + dz * dz > r * r) continue;
        const g = toHull(s.pos, b); if (g < s.near) s.near = g; if (g < 50 && u.side !== s.side && !s.passed.includes(u.id)) { s.passed.push(u.id); near(s, u); }
        if (!sweep(s.prev, s.pos, b, out)) continue; const zones = body?.(u); if (zones && !solid(s, b, zones)) continue;
        if (!best || out.tau < best.tau) best = { shot: s, unit: u.id, tau: out.tau, local: [...out.local], normal: [...out.normal], at: [0, 1, 2].map(i => s.prev[i] + (s.pos[i] - s.prev[i]) * out.tau), into: 'unit' };
      }
      world.block(/** @type {any} */ (s.prev), /** @type {any} */ (s.pos), ray);
      const wet = s.cls !== 'torpedo' && s.cls !== 'depth', y0 = s.prev[1], y1 = s.pos[1], sea = wet && y1 <= 0 && y0 > 0 && world.depth(s.pos[0], s.pos[2]) > 0 ? y0 / (y0 - y1) : Infinity, land = ray.hit ? ray.t : Infinity, t = Math.min(sea, land);
      if (t < (best?.tau ?? Infinity)) best = { shot: s, unit: 0, tau: t, local: [0, 0, 0], normal: [0, 1, 0], at: [0, 1, 2].map(i => s.prev[i] + (s.pos[i] - s.prev[i]) * t), into: sea < land ? 'sea' : 'ground' };
      return best;
    },
  };
}
/**
 * 投射那一刻記在彈上的：多近、比目標高多少、從哪一面、多高、俯角。`aspectDeg`：0＝從船頭那一側、90＝右舷、±180＝船尾、負＝左舷
 * @param {Shot} s @param {import('./roster.js').Unit} from @param {import('./roster.js').Unit | null} to
 */
export function stamp(s, from, to) {
  const r = s.rel, b = from.body; let top = b.pos[1], dive = Math.atan2(-b.vel[1], Math.hypot(b.vel[0], b.vel[2])) * 180 / Math.PI;
  for (const a of from.histAlt) if (a > top) top = a; for (let i = 0; i < 10; i++) if (from.histDive[i] > dive) dive = from.histDive[i];
  r.altM = b.pos[1]; r.diveDeg = dive;
  if (to) { r.rangeM = toHull(b.pos, to.body); r.aboveM = top - to.body.pos[1]; r.aspectDeg = wrap(bearing(to.body.pos[0], to.body.pos[2], b.pos[0], b.pos[2]) - to.body.hdg) * 180 / Math.PI; }
  else { r.rangeM = Infinity; r.aboveM = top; r.aspectDeg = 0; }
}
/** 從上面打：仰角大於 45 度 @param {Shot['rel']} r */
export const above = r => r.aboveM > r.rangeM;
/** 爆炸波及：半徑內的其他單位 @param {readonly import('./roster.js').Unit[]} units @param {number[]} at @param {number} radius @param {number} skip @param {(u: import('./roster.js').Unit, d: number) => void} each */
export function around(units, at, radius, skip, each) {
  for (const u of units) if (u.id !== skip && u.entered && u.left === null && u.body.life !== 'gone' && flat(at, u.body.pos) < radius + u.body.reach) { const d = toHull(at, u.body); if (d < radius) each(u, d); }
}
export { clamp };
