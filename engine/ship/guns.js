// 船上的砲：每一座自己挑目標、自己數多久射一次。只看情報，敵機、飛彈、敵船都是目標；不知道哪一架是玩家。
import { clamp, wrap } from '../core/geom.js';
import { works } from '../core/damage.js';
/** @typedef {import('../core/damage.js').ZoneSpec} ZoneSpec */

/** 沒寫射界的：左右各幾弧度、仰角範圍〔預設值〕 */
const ARC = [-1.4, 1.4], ELEV = [-0.17, 1.48];
/** 砲口比砲座高幾公尺、往前幾公尺〔預設值〕 */
const MUZZLE = 1.4;
/** 一個目標最多分到這艘船幾成的砲；飛彈剩不到幾秒時放寬到幾成。別的砲打別的目標，有得選才算〔預設值〕 */
const SHARE = 0.25, RUSH = { sec: 12, share: 0.5 };
/** 正在打的比新的只差這麼多就不換，免得砲口一直擺〔預設值〕 */
const STICK = 0.75;
/** 船歪到這麼多弧度，砲就不能打〔預設值〕 */
const MAX_HEEL = 0.44;
/** 射控全沒了，誤差乘幾倍〔預設值〕 */
export const BLIND = 1.6;
/** 砲座瞄得多偏（弧度），難度、射控、低空另外乘；彈自己的散開寫在武器檔〔預設值〕 */
const AIM = /** @type {Record<string, number>} */ ({ gun: 0.036, flak: 0.018, shell: 0.005 });
/** 直直飛過來、不會閃的彈比較好瞄：誤差乘幾倍。校正到機砲全活時每秒攔下約 3%〔預設值〕 */
const STRAIGHT = 0.63;
/** 打得到天上的、打得到水面的武器 */
const SKY = ['gun', 'flak'], SEA = ['shell', 'gun'];

/** 一座砲的一種彈。`every`＝一枚接一枚隔幾步，`n`＝一枚代表幾發，`err`＝瞄準誤差（弧度，難度還沒算） @typedef {{ weapon: string, sky: boolean, sea: boolean, far: number, floor: number, low: { belowM: number, factor: number } | null, every: number, n: number, err: number, big: boolean }} Kind */
/** 一座砲。`yaw`、`arc` 順時針弧度，0＝船頭 @typedef {{ id: string, at: readonly number[], yaw: number, arc: readonly number[], elev: readonly number[], zone: ZoneSpec | null, kinds: Kind[], muzzle: string }} Mount */

/** @param {any} w @param {any} m 兵器表的那一座 @param {string} id @returns {Kind} */
function kindOf(w, m, id) {
  const auto = w.rpm > 0 && !(m.reloadSec > 0), n = auto ? m.bundle ?? 8 : 1 /* 單發的一管一管輪流，不合併 */, far = w.release?.maxRangeM ?? w.maxM ?? (w.flight?.lifeSec ?? 4) * (w.speed ?? 800) * 0.8;
  return { weapon: id, sky: SKY.includes(w.class), sea: SEA.includes(w.class), far, floor: w.floorM ?? 0, low: w.lowAlt ?? null, every: Math.max(1, Math.round((auto ? 60 * n / (w.rpm * (m.tubes ?? 1)) : (m.reloadSec ?? w.reloadSec ?? 5) / (m.tubes ?? 1)) * 60)), n, err: AIM[w.class] ?? 0.03, big: w.class !== 'gun' };
}
/**
 * 把兵器表的砲座（哪一種零件、哪一區用什麼武器）對到船體檔的每一座（在哪、朝哪、射界）。同一種零件寫兩筆＝同一座砲有兩種彈，共用裝填。
 * 船體檔沒寫分區的，用兵器表那一筆的分區。沒有船體檔的回空的
 * @param {any} spec @param {any} tables @param {any} [hull] 船體檔 @returns {Mount[]}
 */
export function battery(spec, tables, hull) {
  const short = (/** @type {string} */ id) => id.slice(id.indexOf('.') + 1), zones = /** @type {ZoneSpec[]} */ (spec.zones ?? []), out = /** @type {Mount[]} */ ([]);
  for (const h of hull?.mounts ?? []) {
    const all = (spec.mounts ?? []).filter((/** @type {any} */ m) => short(m.part) === short(h.part)), own = all.filter((/** @type {any} */ m) => m.zone === h.zone), rows = own.length ? own : all.filter(() => h.zone === null || h.zone === undefined); if (!rows.length) continue;
    const kinds = rows.map((/** @type {any} */ m) => { const id = m.weapon ?? m.part, w = tables.weapons?.[id]; return w ? kindOf(w, m, id) : null; }).filter(Boolean); if (!kinds.length) continue;
    out.push({ id: h.id, at: h.at, yaw: h.yaw ?? 0, arc: rows[0].arc ?? h.arc ?? ARC, elev: h.elev ?? ELEV, zone: zones.find(z => z.zone === (h.zone ?? rows[0].zone)) ?? null, kinds, muzzle: h.muzzles?.[0] ?? h.id });
  }
  return out;
}

/** 每一座現在的樣子：下一次第幾步能射、打情報的哪一筆（0＝沒有）、用第幾種彈、打它的誤差要乘幾倍（低空、直直飛來）、上一次有幾座在打、這艘的骰子 @typedef {{ next: number[], on: number[], kind: number[], mul: number[], busy: number, roll: number }} Guns */
/** 開場各座錯開，不會同一步一起響 @param {readonly Mount[]} list @param {number} step @param {number} id @returns {Guns} */
export function openGuns(list, step, id) {
  const g = { next: /** @type {number[]} */ ([]), on: list.map(() => 0), kind: list.map(() => 0), mul: list.map(() => 1), busy: list.length, roll: (id * 7919 + 17) % 2147483647 }; for (const m of list) g.next.push(step + Math.floor(dice(g) * m.kinds[0].every)); return g;
}
/** 這艘船自己的小骰子：只管錯開節奏，跟著存檔 @param {Guns} g */
export function dice(g) { g.roll = g.roll * 16807 % 2147483647; return g.roll / 2147483647; }

/** 一個可以打的目標 @typedef {{ id: number, x: number, y: number, z: number, d: number, eta: number, want: number, sky: boolean, shot: boolean, load: number, cap: number }} Foe */
const FOES = /** @type {Foe[]} */ ([]);
/** 從情報挑出可以打的：認得出是敵人的；衝著我方來、快到了的，不認得也算。先打最快到的、再打最近的、再打正在衝著自己來的 @param {any} s @param {any} K @param {readonly any[]} intel @param {any} goal @param {number} step */
function foes(s, K, intel, goal, step) {
  let n = 0; for (const c of intel) {
    if (c.bearingOnly || c.iff === 'friend' || c.iff === 'neutral' || c.id < 0) continue; const eta = c.threat?.etaSec ?? Infinity; if ((c.iff !== 'enemy' || c.level === 'unknown') && !(c.iff !== 'friend' && eta <= 20)) continue;
    const shot = c.type === 'missile', sky = shot || K.air(c.type); if (!sky && !(K.halfOf(c.type) > 0)) continue;
    const t = clamp(step - (c.step ?? step), 0, 120) / 60, x = c.pos[0] + c.vel[0] * t - s.pos[0], y = c.pos[1] + c.vel[1] * t, z = c.pos[2] + c.vel[2] * t - s.pos[2], d = Math.hypot(x, y, z); if (d > K.reach) continue;
    // 幾秒到：情報說的，或照現在靠近的速度；沒有在靠近的只看遠近
    const near = -(x * c.vel[0] + y * c.vel[1] + z * c.vel[2]) / (d || 1), sec = Math.min(eta, near > 5 ? d / near : Infinity, 90), f = FOES[n] ??= { id: 0, x: 0, y: 0, z: 0, d: 0, eta: 0, want: 0, sky: false, shot: false, load: 0, cap: 0 }; n++;
    f.id = c.id; f.x = x; f.y = y; f.z = z; f.d = d; f.eta = sec; f.sky = sky; f.shot = shot; f.load = 0; f.cap = 0; f.want = sec + d / 200 - (c.threat?.target === s.id ? 5 : 0) - (goal?.contact === c.id ? 30 : 0);
  }
  return n;
}
/** 這座砲現在打不打得到它；打得到回傳第幾種彈，打不到是 -1 @param {Mount} m @param {Foe} f @param {any} s @param {number} cos @param {number} sin */
function reach(m, f, s, cos, sin) {
  const off = wrap(Math.atan2(cos * f.x + sin * f.z, sin * f.x - cos * f.z) - m.yaw); if (off < m.arc[0] || off > m.arc[1]) return -1; const up = Math.atan2(f.y - s.pos[1] - m.at[1], Math.hypot(f.x, f.z)); if (up > m.elev[1] || up < m.elev[0] - 0.05) return -1;
  for (let i = 0; i < m.kinds.length; i++) { const k = m.kinds[i]; if ((f.sky ? k.sky : k.sea) && f.d <= k.far && !(f.sky && f.y < k.floor)) return i; } return -1;
}
/** 目標太低，命中剩 `factor` 成：命中和誤差的平方成反比 @param {Kind} k @param {Foe} f */
const lowly = (k, f) => f.sky && k.low && f.y < k.low.belowM ? 1 / Math.sqrt(Math.max(0.01, k.low.factor)) : 1;
/**
 * 每一座挑一個目標。分配：每個目標有上限，滿了就去打下一個；別的都打不到才擠進去
 * @param {any} s @param {any} K @param {any} q @param {readonly any[]} intel @param {any} skill @param {number} step
 */
export function pick(s, K, q, intel, skill, step) {
  const list = /** @type {Mount[]} */ (K.guns), g = /** @type {Guns} */ (s.guns); if (!list.length) return; const n = Math.abs(s.heel) > MAX_HEEL ? 0 : foes(s, K, intel, q.goal, step); s.aimErr = skill.aimErr ?? 1; s.gap = skill.fireGap ?? 1;
  if (!n) { g.on.fill(0); g.busy = list.length; return; }
  const cos = Math.cos(s.hdg), sin = Math.sin(s.hdg); let sky = 0; for (let i = 0; i < n; i++) if (FOES[i].sky) sky++;
  for (let i = 0; i < n; i++) { const f = FOES[i]; f.cap = Math.max(1, Math.ceil(g.busy * Math.max(f.shot && f.eta < RUSH.sec ? RUSH.share : 0, f.sky ? Math.max(SHARE, 1 / sky) : 1))); }
  let busy = 0; for (let i = 0; i < list.length; i++) {
    const m = list[i]; if (m.zone && !works(m.zone, s.zones[m.zone.zone], s.power)) { g.on[i] = 0; continue; }
    let best = null, kind = 0, cost = Infinity, spare = null, spareKind = 0, spareCost = Infinity;
    for (let j = 0; j < n; j++) {
      const f = FOES[j], w = f.want * (f.id === g.on[i] ? STICK : 1); if (w >= spareCost && w >= cost) continue; const k = reach(m, f, s, cos, sin); if (k < 0) continue;
      if (f.load < f.cap) { if (w < cost) { cost = w; best = f; kind = k; } } else if (w < spareCost) { spareCost = w; spare = f; spareKind = k; }
    }
    if (!best) { best = spare; kind = spareKind; } if (!best) { g.on[i] = 0; continue; } best.load++; busy++;
    // 換了目標：反應時間過了才開火
    if (best.id !== g.on[i]) { g.on[i] = best.id; g.next[i] = Math.max(g.next[i], step + Math.round((skill.reactSec ?? 1.2) * 60 * (0.5 + dice(g)))); } g.kind[i] = kind; g.mul[i] = (best.shot ? STRAIGHT : 1) * lowly(m.kinds[kind], best);
  }
  g.busy = Math.max(4, busy);
}
/** 這一步要射的。沒有就回傳同一個空清單 @param {any} s @param {any} K @param {number} step @returns {any[]} */
export function shoot(s, K, step) {
  const list = /** @type {Mount[]} */ (K.guns), g = /** @type {Guns} */ (s.guns); let out = NONE;
  for (let i = 0; i < list.length; i++) {
    if (g.on[i] === 0 || step < g.next[i]) continue; const m = list[i], k = m.kinds[g.kind[i]]; if (m.zone && !works(m.zone, s.zones[m.zone.zone], s.power)) continue;
    g.next[i] = step + Math.max(1, Math.round(k.every * s.gap * (0.85 + 0.3 * dice(g))));
    if (out === NONE) out = []; out.push({ weapon: k.weapon, contact: g.on[i], count: 1, muzzle: m.muzzle, gun: { id: m.id, at: [m.at[0], m.at[1] + MUZZLE, m.at[2]], errRad: k.err * s.aimErr * s.blur * g.mul[i], rounds: k.n } });
  }
  return out;
}
const NONE = /** @type {any[]} */ ([]);
