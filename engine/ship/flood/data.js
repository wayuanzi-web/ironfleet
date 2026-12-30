// 沉沒資料（`sink.json` 的內容，由組開場放在 `tables.sinks`）與依打法換的十二格 → 物理要的數字。白名單以外的一律擋下，不補預設船型。
import { KNOBS } from './phys.js';

const SIDE = { P: -1, C: 0, S: 1 }, R2D = 180 / Math.PI;
/** 內容能依兵器換的只有這些；`magazine` 裡再八格 */
export const TUNABLE = Object.freeze(['clockScale', 'counterFloodMaxM3', 'innerBreach', 'magazine', 'burnPumpSec']);
const MAGAZINE = Object.freeze({ direct: true, igniteBy: ['bomb', 'missile', 'shell-ap'], directHits: 3, fuseSec: 40, fire: true, burnSec: 100, capsize: false, tiltDeg: 120 });
/** 一座彈藥庫旁邊的火最多這麼旺，燒 `burnSec` 秒剛好引爆 */
export const FULL_FIRE = 1.8;
const STRIPS = 60;
/** 斷開的殘段多久漏光封住的空氣，遊戲的秒；1.5 倍這個時間灌滿。推估：大船的殘段實際浮幾分鐘到幾小時，這裡取幾分鐘，讓畫面和狀態在同一場裡對得上 */
export const AIR_SEC = 240;
/** 整艘沒斷、翻過去或歪著漂的船，進入「沉沒中」幾秒後還看得見，才開始同一套漏氣。推估：正常沉得完的多半在這之前就沉完，不會被它改到。戰役檔不能改 */
export const HULL_AIR_WAIT_SEC = 300;

const deg = (/** @type {any} */ o, /** @type {string} */ k) => o[k + 'Deg'] ?? (o[k + 'Rad'] === undefined ? undefined : o[k + 'Rad'] * R2D);   // 檔案寫度，組開場換成弧度；兩種都收
const fail = (/** @type {any} */ sink, /** @type {string} */ why) => { throw Error(`沉沒資料 ${sink?.id ?? '（沒有代號）'}：${why}`); };

/** 沒有寫剖面格的船：六十條照切面分，越靠近切面越不會切歪 @param {any} s */
function grid(s) {
  const e = [s.stations[0].z, ...s.cuts, s.stations.at(-1).z], L = e.at(-1) - e[0], n = e.slice(1).map((z, i) => Math.max(3, Math.round((z - e[i]) / L * STRIPS)));
  return n.map((k, i) => [e[i], e[i + 1], k]);
}

/** @param {any} s 沉沒檔 @returns {any} makePhysics 要的那一包 */
export function toPhys(s) {
  for (const k of ['massT', 'gmM', 'rollSec', 'stations', 'compartments', 'cuts', 'segments', 'weights', 'magazines', 'openings']) if (s?.[k] === undefined) fail(s, '少了 ' + k);
  for (const k of Object.keys(s.knobs ?? {})) if (!(k in KNOBS)) fail(s, `不認得的旋鈕 ${k}`);
  const p = s.physics ?? {}, half = s.stations.at(-1).z;
  return {
    id: s.id, mass: s.massT, gm: s.gmM, roll: s.rollSec, half, ...p, ...(s.levels && s.stations[0].half && { lv: s.levels }),
    st: s.stations.map((/** @type {any} */ q) => [q.z, q.deck, q.wl, q.deckY, q.keelY, q.flat ?? 0, q.n ?? 2, ...(q.half ?? [])]),
    zn: s.compartments.map((/** @type {any} */ c) => [c.id, c.z0, c.z1, SIDE[/** @type {'P'} */ (c.side)], c.y0, c.y1, c.volM3, c.perm, c.xM, c.capT, c.to.join(' ')]),
    cuts: s.cuts, segs: s.segments.map((/** @type {any} */ q) => [q.id, q.z0, q.z1]), grid: p.grid ?? grid(s),
    tur: (s.turrets ?? []).map((/** @type {any} */ t) => [t.id, ...t.at, t.tons, t.r]),
    mags: s.magazines.map((/** @type {any} */ m) => [m.id, m.z0, m.z1, m.turret || '', m.tons, ...(m.kind && m.kind !== 'shell' ? [m.kind] : [])]),
    wt: s.weights.map((/** @type {any} */ w) => [w.z0, w.z1, w.tons]), bb: (s.spotWeights ?? []).map((/** @type {any} */ w) => [w.z, w.tons]),
    open: s.openings, knob: s.knobs ?? {},
  };
}

const num = (/** @type {any} */ v, /** @type {number} */ lo, /** @type {number} */ hi = Infinity) => typeof v === 'number' && v >= lo && v <= hi;
const CHECK = /** @type {Record<string, (v: any) => boolean>} */ ({
  clockScale: v => num(v, 0.01), counterFloodMaxM3: v => num(v, 0) && v < Infinity, innerBreach: v => num(v, 0, 1), burnPumpSec: v => num(v, 0), magazine: v => !!v && typeof v === 'object',
  direct: v => typeof v === 'boolean', fire: v => typeof v === 'boolean', capsize: v => typeof v === 'boolean', igniteBy: v => Array.isArray(v), directHits: v => Number.isInteger(v) && v >= 1, fuseSec: v => num(v, 0), burnSec: v => num(v, 0), tiltDeg: v => num(v, 0, 180), tiltRad: v => num(v, 0, Math.PI),
});
const MAG = [...Object.keys(MAGAZINE), 'tiltRad'];
/** 只收白名單 @param {any} s @param {any} t @param {readonly string[]} names @param {string} at */
function only(s, t, names, at) {
  for (const [k, v] of Object.entries(t ?? {})) { if (!names.includes(k)) fail(s, `不能依打法改 ${at}${k}；能改的只有 ${names.join('、')}`); if (!CHECK[k](v)) fail(s, `${at}${k} 不可以是 ${JSON.stringify(v)}`); }
}

/**
 * 十二格套好以後的樣子。`tuned`＝組開場算好的那一份，沒寫的用沉沒檔的 @param {any} s @param {any} [tuned]
 * @returns {{ o: Record<string, number>, direct: { on: boolean, by: readonly string[], hits: number, sec: number }, burnSec: number, pumpSec: number, judge: { floodT: number, capsizeDeg: number, holdSec: number, crack: number } }}
 */
export function tune(s, tuned = {}) {
  only(s, tuned, TUNABLE, ''); only(s, tuned.magazine, MAG, 'magazine.');
  const base = Object.fromEntries(TUNABLE.filter(k => s[k] !== undefined).map(k => [k, s[k]])); only(s, base, TUNABLE, ''); only(s, base.magazine, MAG, 'magazine.');
  const v = { burnPumpSec: 0, ...base, ...tuned }, m = { ...MAGAZINE, ...base.magazine, ...tuned.magazine }, tilt = deg(tuned.magazine ?? {}, 'tilt') ?? deg(base.magazine ?? {}, 'tilt') ?? MAGAZINE.tiltDeg;
  for (const k of ['clockScale', 'counterFloodMaxM3', 'innerBreach']) if (v[k] === undefined) fail(s, '少了 ' + k);
  if (!num(s.floodT, 1)) fail(s, '少了 floodT');
  return {
    o: { lock3: 1, v0: 0, tc: v.clockScale, cfMax: v.counterFloodMaxM3, inner: v.innerBreach, fire: m.fire ? 1 : 0, heatMax: m.burnSec * FULL_FIRE * v.clockScale, tiltMag: m.capsize ? 1 : 0, magTilt: tilt, airSec: s.knobs?.airSec ?? AIR_SEC },
    direct: { on: m.direct, by: m.igniteBy, hits: m.directHits, sec: m.fuseSec }, burnSec: m.burnSec, pumpSec: v.burnPumpSec,
    judge: { floodT: s.floodT, capsizeDeg: deg(s, 'capsize') ?? 35, holdSec: s.holdSec ?? 3, crack: .12 },
  };
}
