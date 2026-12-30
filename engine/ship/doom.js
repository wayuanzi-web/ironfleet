// 沒救了沒有、怎麼沉的：往後預跑浮沉到底，結果就是最後的結果。一場同時只有一艘在跑，其他排隊；跑到哪、輪到誰都在船自己的狀態裡，存檔還原接著跑，落在同一步。
import { verdict } from './verdict.js';
import { turn, quat } from '../core/geom.js';
/** @typedef {ReturnType<typeof import('./flood/index.js').makeFlood>} FloodKit */

const R2D = 180 / Math.PI, SEC = 60, PAD = /** @type {any} */ ({});
/** 每一核心步預跑幾小步〔設計書二 9.7〕。改小判定不變，只是晚一點知道 */
export const AHEAD = 20;
/** 沒判成致命傷的，每幾秒再看一次；還在反注水的，最後中彈幾秒後也看一次 */
const AGAIN = 30 * SEC, WAIT = 60 * SEC;
/** 彈藥庫炸了給旁邊的船多大一下：一公斤的立方根乘幾公尺、最遠幾公尺、多重〔預設值〕 */
const BOOM = { m: 3, far: 250, power: 120 };

/** 彈藥庫、油槽對到船體檔的哪一區：前後疊在一起的那一座，沒有就用自己的代號。沉法的第幾座照裝砲彈的由前往後數，油氣庫算機庫那一種 @param {any} sink @param {readonly any[]} zones @returns {Record<string, { zone: string, way: string }>} */
export function rooms(sink, zones) {
  let n = 0; return Object.fromEntries((sink.magazines ?? []).map((/** @type {any} */ m) => {
    const gas = m.kind === 'gas', mid = (m.z0 + m.z1) / 2, l = zones.filter(z => z.kind === (gas ? 'fuel' : 'magazine') && z.at).sort((a, b) => Math.abs(a.at[2] - mid) - Math.abs(b.at[2] - mid)), z = l[0] && Math.abs(l[0].at[2] - mid) < 15 ? l[0].zone : null; if (!gas) n++;
    return [m.id, { zone: z ?? m.id, way: gas ? 'hangar' : 'magazine-' + Math.min(3, n) }];
  }));
}
/** 切面是第幾刀 @param {any} s @param {number} z */
const cut = (s, z) => { const l = s.K.sink.cuts ?? []; let b = 0; for (let i = 1; i < l.length; i++) if (Math.abs(l[i] - z) < Math.abs(l[b] - z)) b = i; return String(b); };
const Q = [0, 0, 0, 1];
/** 船上的一點在世界的哪裡 @param {any} s @param {readonly number[]} p */
export const out = (s, p) => turn(quat(s.hdg, s.trim, s.heel, Q), p[0], p[1], p[2], [0, 0, 0]).map((v, i) => v + s.pos[i]);

/** 浮沉報的事 → 核心發的事件；讓船沉的那一下記著，沉法要看 @param {any} s */
export function relay(s) {
  const F = s.flood; if (!F.news.length) return;
  for (const n of F.news.splice(0)) {
    const r = n.magazine === undefined ? null : s.K.rooms[n.magazine], zone = r?.zone;
    if (n.kind === 'cookoff-start') s.news.push({ kind: 'cookoff-start', zone, data: { zone, sec: n.sec } }); else if (n.kind === 'cookoff-cancel') s.news.push({ kind: 'cookoff-cancel', zone, data: { zone } });
    else if (n.kind === 'cookoff') {
      const kg = n.tons * 1000; s.news.push({ kind: 'blast', zone, data: { zone }, local: n.local, chargeKg: kg, medium: 'inside', hurt: { power: BOOM.power, radiusM: Math.min(BOOM.far, BOOM.m * Math.cbrt(kg)), igniteP: 0.3 } });
      const a = s.zones[/** @type {string} */ (zone)]; if (a) { a.hp = a.hpFrac = 0; a.state = 'destroyed'; a.until = 0; } if (s.boom === null && (F.dyingAt < 0 || F.t - F.dyingAt < 0.1)) { s.boom = s.chained && n.why !== 'direct' ? 'hangar' : r?.way ?? 'magazine-1'; s.boomBy = n.why; }
    } else if (n.kind === 'crack') s.news.push({ kind: 'crack', data: { stage: 'start', cut: cut(s, n.z) } }); else if (n.kind === 'break') { s.news.push({ kind: 'crack', data: { stage: 'split', cut: cut(s, n.z) } }); if (F.dyingAt < 0 || F.t - F.dyingAt < 0.1) s.broke = true; }
    else if (n.kind === 'capsize') { s.news.push({ kind: 'capsize', data: { side: n.side } }); s.turned = n.side; } else if (n.kind === 'submerge') s.news.push({ kind: 'submerge', data: { part: 'whole' } });
    else if (n.kind === 'bottom' && s.life !== 'ok') s.news.push({ kind: 'crash', local: [0, -s.K.draft, 0], massKg: s.spec.tons * 1000, medium: 'ground', data: { into: 'ground' } });
  }
}
/** 沉沒中：哪一頭先沒進水裡，各說一次 @param {any} s */
export function dip(s) {
  for (const [i, part, k] of /** @type {const} */ ([[1, 'bow', 1], [2, 'stern', -1]])) if (!(s.dips & i) && Math.abs(s.heel) < 1 && s.pos[1] + s.K.deckY * Math.cos(s.heel) + k * s.half * 0.95 * Math.sin(s.trim) < 0) { s.dips |= i; s.news.push({ kind: 'submerge', data: { part } }); }
}

/** 進入沉沒中的那一步：留一份那一刻的船況給演出，開始往後看它怎麼沉 @param {FloodKit} flood @param {any} s @param {[number, number, number]} depth */
export function begin(flood, s, depth) { const F = s.flood, cr = F.S?.cr; if (cr && cr.c >= F.set.judge.crack) s.broke = true; s.scene = { flood: flood.save(F), depth, at: s.t / SEC }; s.run = { why: 'verdict', win: -1, a: flood.ahead(F, depth) }; }
/** 該不該看看是不是沒救了 @param {FloodKit} flood @param {any} s @param {[number, number, number]} depth @param {{ counterLeftM3: number, floodT: number, power: boolean }} p */
export function worry(flood, s, depth, p) {
  if (s.life !== 'ok' || s.run || s.t < s.look || !(p.floodT > 0) || s.calm) return; if (p.counterLeftM3 > 0.5 && p.power && s.t - s.lastHit < WAIT) return;
  s.look = 1; s.run = { why: 'doom', win: -1, a: flood.ahead(s.flood, depth), from: s.t, wet: p.floodT };
}
/** 又中了水下傷：看到一半的從頭看 @param {any} s */
export const again = s => { if (s.run?.why === 'doom' && s.look === 0) s.run = null; };

/** 這一場正在排隊的：這一步出價最好的那一艘下一步跑。只是暫存，還原後第一步就重排好，結果一樣 @type {WeakMap<object, { t: number, best: any }>} */
const lines = new WeakMap();
/** 先後：定沉法的、編號小的 @param {any} a @param {any} b */
const before = (a, b) => (a.run.why === 'verdict' ? 0 : 1) - (b.run.why === 'verdict' ? 0 : 1) || a.id - b.id;
/** 每一核心步叫一次 @param {FloodKit} flood @param {any} s @param {object} world @param {number} steps */
export function look(flood, s, world, steps) {
  if (!s.run) return; if (s.run.win === s.t && flood.advance(s.run.a, steps)) { finish(flood, s); return; }
  let l = lines.get(world); if (!l) { l = { t: -1, best: null }; lines.set(world, l); } if (l.t !== s.t) { l.t = s.t; l.best = null; }
  if (!l.best || before(s, l.best) < 0) { if (l.best?.run) l.best.run.win = -1; l.best = s; s.run.win = s.t + 1; }
}
/** 等不到了（已經沉到看不見、這一段要結束）：當場跑完 @param {FloodKit} flood @param {any} s */
export function hurry(flood, s) { if (s.run?.why !== 'verdict') { s.run = null; return; } while (!flood.advance(s.run.a, 400)); finish(flood, s); }
/** 跑完了 @param {FloodKit} flood @param {any} s */
function finish(flood, s) {
  const { why, a, from, wet } = s.run, f = a.facts; s.run = null;
  if (why === 'doom') {
    if (f.sinksIn >= 0) { s.life = 'doomed'; s.why = { counterFloodLeftM3: 0, side: Math.abs(f.heelDeg) < 1 ? null : f.heelDeg < 0 ? 'port' : 'starboard', etaSec: Math.max(0, f.sinksIn - (s.t - from) / SEC) }; }
    else { s.look = s.t + AGAIN; s.calm = Math.abs(flood.pose(a.s, PAD).floodT - wet) < s.spec.tons * 1e-3; } return;   // 水不再動的就不必一直看
  }
  const turned = s.turned || (f.capsizeIn >= 0 ? f.side : ''), late = s.boom === null && f.magazineIn >= 0 && f.capsizeIn >= 0 && f.magazineIn > f.capsizeIn;
  settleOn(s, { half: s.half, hits: s.hits, heelDeg: f.heelDeg, trimDeg: f.trimDeg, maxHeelDeg: Math.max(s.maxHeel * R2D, f.sinksIn > 0 ? f.maxHeelDeg : 0), capsizeIn: turned ? Math.max(0, f.capsizeIn) : -1, side: turned, boom: s.boom, lateBoom: late, broke: s.broke, burnt: s.burnt });
}
const CAUSE = /** @type {Record<string, string>} */ ({ break: 'break', 'capsize-explode': 'capsize', 'cap-left': 'capsize', 'cap-right': 'capsize', 'burn-out': 'fire' });
/** 沉法定案，演出要的那一包一起備好，只交一次 @param {any} s @param {import('./verdict.js').Facts} facts */
export function settleOn(s, facts) {
  const v = verdict(s.K.rule, facts); s.sinkClass = v.sinkClass; s.also = v.also; s.cause = s.boom !== null ? s.boomBy === 'fire' ? 'cook-off' : 'magazine' : CAUSE[v.sinkClass] ?? 'flood';
  if (s.scene) { s.sink = { flood: s.scene.flood, depth: s.scene.depth, verdict: { sinkClass: v.sinkClass, also: [...v.also] }, at: s.scene.at }; s.scene = null; }
}
/** 沒有沉沒中就擱在海底的：照現在的樣子判 @param {any} s */
export const now = s => settleOn(s, { half: s.half, hits: s.hits, heelDeg: s.heel * R2D, trimDeg: s.trim * R2D, maxHeelDeg: s.maxHeel * R2D, capsizeIn: s.turned ? 0 : -1, side: s.turned, boom: s.boom, lateBoom: false, broke: s.broke, burnt: s.burnt });
