// 沉沒的演出：接模擬交來的那一份船況，在背景錄好完整的沉沒，拿來放映。船的狀態只有一份、在模擬裡：這裡只讀，有演沒演，模擬一步都不變。
import { Matrix4, Quaternion, Vector3 } from 'three';
import { generic } from '../../ship/flood/generic.js';
import { alive, glob, sample } from '../../ship/flood/record.js';
import { largest, makeEyes, plan } from './cams.js';
import { dry, script as cuesOf } from './cues.js';
import { edit, length } from './edit.js';
import { makeHulks } from './hulk.js';
import { differs } from './judge.js';
import { makeQueue } from './queue.js';
import { rooms } from './rooms.js';
import { script } from './script.js';
import { rough, shapeOf } from './shape.js';
import { makeStir } from './water.js';
/** @typedef {import('../../public.d.ts').FrameInfo} FrameInfo */
/** @typedef {import('../../public.d.ts').CameraIntent} CameraIntent */
/** @typedef {import('../../public.d.ts').UnitView} UnitView */
/** 船的行為交出來的（快照的 `sink`，沉沒中才有）：`flood`＝`makeFlood().save()`、`depth`＝水深、`verdict`＝定案、`at`＝第幾秒進入沉沒中 @typedef {{ flood?: any, depth?: number | readonly [number, number, number], verdict?: import('./judge.js').Verdict, at?: number }} SinkView */
/** 現在放到哪。`say`＝這一刻的字幕（語言檔的代號，`n` 是幾分鐘）；`from`＝用錄的還是腳本 @typedef {{ unit: number, state: 'wait' | 'play', f: number, dur: number, brief: boolean, from: '' | 'tape' | 'script', shot: string, say: { key: string, n?: number } | null }} Cine */
/** 字幕：錄製的事件 → 語言檔的代號 */
export const SAY = /** @type {Record<string, string>} */ ({ crackStart: 'sink.crack', split: 'sink.split', breakDone: 'sink.apart', mag: 'sink.magazine', capsize: 'sink.capsize', lightsOut: 'sink.dark', vertical: 'sink.upright', submerged: 'sink.under', keelBlast: 'sink.keel', later: 'sink.later', soon: 'sink.soon' });
/** 交接那一格和模擬的姿態一模一樣，錄的動作在這幾秒內接手 */ export const BLEND = 2;
const F16 = new Float32Array(16), ONE = new Vector3(1, 1, 1), ease = (/** @type {number} */ v) => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); };
/** 直向視角 → 橫向（用 16:9 算，直的手機看到的上下多一點） @param {number} v */ const across = v => 2 * Math.atan(Math.tan(v * Math.PI / 360) * 16 / 9) * 180 / Math.PI;

/**
 * 錄製的世界擺到遊戲的海上，外加交接那一格的補差。純算式，測試直接叫
 * @param {any} rec @param {{ pos: readonly number[], rot: readonly number[] }} u 交接那一刻的單位
 */
export function anchor(rec, u) {
  sample(rec, 0, 0, F16); const M0 = new Matrix4().fromArray(F16), rot = new Quaternion().fromArray(/** @type {any} */ (u.rot)), f = new Vector3(0, 0, -1).applyQuaternion(rot), yaw = Math.atan2(-f.x, -f.z), base = new Matrix4().makeRotationY(yaw), at = new Vector3().setFromMatrixPosition(M0).applyMatrix4(base); base.setPosition(u.pos[0] - at.x, 0, u.pos[2] - at.z);
  const U0 = new Matrix4().compose(new Vector3().fromArray(/** @type {any} */ (u.pos)), rot, ONE), rest = new Matrix4().multiplyMatrices(base, M0).invert().multiply(U0), rp = new Vector3(), rq = new Quaternion(), rs = new Vector3(), none = new Quaternion(), P = new Vector3(), Q = new Quaternion(), E = new Matrix4(), world = new Matrix4(); rest.decompose(rp, rq, rs);
  return { /** 這一刻錄製的世界在哪；`now`＝模擬裡的船現在走到哪（時鐘沒停的時候跟著） */ world(/** @type {readonly number[] | undefined} */ now = undefined) { world.copy(base); if (now) { world.elements[12] += now[0] - u.pos[0]; world.elements[14] += now[2] - u.pos[2]; } return world; },
    /** 補差：一開始是全部，`BLEND` 秒後沒有 @param {number} sec @param {Matrix4} m */ settle(m, sec) { const k = 1 - ease(sec / BLEND); return k > 0 ? m.multiply(E.compose(P.copy(rp).multiplyScalar(k), Q.copy(none).slerp(rq, k), ONE)) : m; } };
}

/**
 * @param {{
 *   base?: any, sinkOf: (unit: string) => any, size?: (unit: string) => readonly number[] | undefined, body?: (unit: string) => any,
 *   file?: (name: string) => Promise<ArrayBuffer>, play?: (id: string, at: any, o?: any) => { stop(): void }, water?: (p: import('./water.js').Push) => unknown, look?: any, solid?: { surface(x: number, z: number): number, ground(x: number, z: number): number }, mode?: () => 'full' | 'brief' | 'off',
 *   note?: (what: string, why: string) => void, spawn?: () => any, clock?: () => number, stepSec?: number }} o
 * `base`＝`openBase()`；`sinkOf`＝那一型的沉沒檔，沒有回 null；`size`＝[寬, 高, 長]，沒有沉沒檔的船用；`body`＝那一型的 hull.json，用來知道哪一區沉到水下、火該熄；`file`＝讀產物清單裡的一個檔（沉沒版模型用，沒給就用一般模型）；`play`＝`fx.play`；`water`＝推一下互動海面（`p => fx.water?.push(p, 鏡頭位置)`），沒給就只有水花；`look`＝`makeLook()`，船上的彈痕焦痕照帶；`mode`＝設定的 `sinkCine`
 */
export function makeSink(o) {
  const { base = null, play } = o, note = o.note ?? (() => {}), solid = o.solid ?? { surface: () => 0, ground: () => -1e4 }, queue = makeQueue({ spawn: o.spawn, clock: o.clock, note: /** @type {any} */ (note) }), hulks = base ? makeHulks({ base, marked: !!o.look?.marked, file: o.file, note: /** @type {any} */ (note) }) : null, stepSec = o.stepSec ?? 1 / 60, stir = o.water ? makeStir(o.water) : null;
  /** @typedef {{ id: number, unit: string, sink: any, shape: import('./shape.js').Shape, view: SinkView, u0: { pos: number[], rot: number[] }, t0: number, take: import('./queue.js').Take | null, rec: any, from: '' | 'tape' | 'script', why: string, anchor: ReturnType<typeof anchor> | null, hulk: any, warm: boolean, seen: boolean, last: number, live: { cue: any, h: { stop(): void }, end: number }[], cues: { t: number, cue: any }[], parts: Record<string, number>, matrix: Matrix4, split: boolean, gone: boolean }} Ship */
  /** @type {Map<number, Ship>} */ const ships = new Map(); let film = /** @type {any} */ (null), shift = 0, first = true, ms = 0;
  /** @type {Map<string, any>} */ const guessed = new Map();
  /** 沒做過專屬資料：照長寬高給一份通用分艙 @param {string} unit */
  function sinkOf(unit) { const own = o.sinkOf(unit); if (own) return own; let g = guessed.get(unit); if (!g) { const s = o.size?.(unit) ?? [14, 20, 110]; g = generic(rough(unit, s)); guessed.set(unit, g); note('沉沒', `「${unit}」沒有沉沒檔，用通用分艙`); } return g; }
  const copy = (/** @type {readonly number[]} */ a) => [...a];

  /** 看到一艘進入沉沒中就排進去錄 @param {UnitView} u @param {number} t */
  function meet(u, t) {
    const v = /** @type {SinkView} */ (/** @type {any} */ (u).sink) ?? {}, sink = sinkOf(u.unit), s = /** @type {Ship} */ ({ id: u.id, unit: u.unit, sink, shape: shapeOf(sink), view: v, u0: { pos: copy(u.pos), rot: copy(u.rot) }, t0: v.at ?? t, take: null, rec: null, from: '', why: '', anchor: null, hulk: null, warm: false, seen: false, last: 0, live: [], cues: [], parts: { ...u.parts }, matrix: new Matrix4(), split: false, gone: false });
    ships.set(u.id, s); if (v.flood) s.take = queue.ask({ id: u.id, sink, flood: v.flood, depth: v.depth ?? 200, rank: 0 }); else { scripted(s, '沒有交來船況'); } return s;
  }
  /** 腳本版 @param {Ship} s @param {string} why */
  function scripted(s, why) {
    const f = s.view.flood, h = headings(s.u0), boom = (f?.S?.MG ?? []).filter((/** @type {any} */ g) => g.st).map((/** @type {any} */ g) => g.id);
    s.rec = script({ sink: s.sink, verdict: s.view.verdict ?? { sinkClass: h.heel < -8 ? 'cap-left' : h.heel > 8 ? 'cap-right' : 'even' }, heelDeg: h.heel, trimDeg: h.trim, sinkM: -s.u0.pos[1], depth: s.view.depth ?? 200, boom, broke: (f?.S?.B?.length ?? 1) > 1, seed: s.id + 1 }); s.from = 'script'; s.why = why; note('沉沒', `第 ${s.id} 艘用腳本版：${why}`); arrive(s);
  }
  /** @param {Ship} s */
  function arrive(s) { s.anchor = anchor(s.rec, s.u0); s.cues = play ? cuesOf(s.rec, s.shape) : []; }
  /** 錄好了沒；錄出來和定案不一樣就換腳本版 @param {Ship} s */
  function check(s) {
    if (s.rec || !s.take) return; if (s.take.state === 'ready') { const why = differs(s.view.verdict, s.take.rec, s.sink); if (why) scripted(s, why); else { s.rec = s.take.rec; s.from = 'tape'; arrive(s); } } else if (s.take.state === 'broken' && !queue.dead) scripted(s, s.take.why);
  }
  /** 斷開以後的畫法先備好 @param {Ship} s */
  function ready(s) {
    if (!hulks || s.hulk) return; const model = base.models.all.get(s.unit); if (!model) return; s.hulk = hulks.open({ shape: s.shape, model, seed: s.id, rooms: () => s.take?.rec?.rooms ?? rooms(s.shape) }); if (!s.warm && s.rec?.bodies?.length > 1) { s.warm = true; void s.hulk.warm().catch((/** @type {any} */ e) => note('沉沒', String(e?.message ?? e))); }
  }

  /** 效果：這一格經過的事件 @param {Ship} s @param {number} r0 @param {number} r1 @param {boolean} jump 剪掉的那一段不補 */
  function fire(s, r0, r1, jump) {
    if (!play) return; const W = s.anchor?.world(), p = new Vector3(); if (!W) return;
    for (const c of s.cues) { const at = c.t; if (at < r0 || at >= r1 || (jump && at < r1 - 1.5 && !(c.cue.sec && at + c.cue.sec > r1))) continue; if (!dry(s.rec, c.cue, Math.min(r1, s.rec.dur))) continue; p.fromArray(c.cue.at).applyMatrix4(W); const onBody = c.cue.lp && c.cue.body === largest(s.rec, r1), h = play(c.cue.fx, [p.x, p.y, p.z], { dose: c.cue.dose, seed: Math.round(at * 100) + s.id, ...(c.cue.sec ? { sec: c.cue.sec } : {}), ...(onBody ? { unit: s.id } : {}) }); if (c.cue.sec) s.live.push({ cue: c.cue, h, end: at + c.cue.sec }); }
    s.live = s.live.filter(l => { if (r1 > l.end) return false; if (dry(s.rec, l.cue, r1)) return true; l.h.stop(); return false; });
  }
  const hush = (/** @type {Ship} */ s) => { for (const l of s.live) l.h.stop(); s.live = []; };

  const MW = new Matrix4(), QP = new Vector3(), QQ = new Quaternion(), QS = new Vector3(), fake = /** @type {Map<number, any>} */ (new Map());
  /** 錄製的第 r 秒，這一艘在哪；回傳照快照的樣子、換掉姿態的那一份 @param {Ship} s @param {UnitView} u @param {number} r @param {number} since 接手幾秒了 @param {boolean} follow */
  function stand(s, u, r, since, follow) {
    const id = largest(s.rec, r), W = /** @type {any} */ (s.anchor).world(follow ? u.pos : undefined); sample(s.rec, id, r, F16); MW.fromArray(F16).premultiply(W); if (since < BLEND) /** @type {any} */ (s.anchor).settle(MW, since); s.matrix.copy(MW); MW.decompose(QP, QQ, QS); let n = 0; for (let i = 0; i < s.rec.nb; i++) if (alive(s.rec, i, r)) n++; s.split = n > 1 || s.rec.bodies[id].kind !== 'hull'; s.gone = n === 0;
    const pos = [QP.x, QP.y, QP.z], rot = [QQ.x, QQ.y, QQ.z, QQ.w]; return { ...u, pos, rot, prevPos: pos, prevRot: rot, vel: [0, 0, 0], life: 'dying', zones: calm(s, u.zones) };
  }
  /** 沉到水下的那一區，火就熄；斷了以後不再照整艘的位置畫 @param {Ship} s @param {any} zones */
  function calm(s, zones) {
    const book = o.body?.(s.unit)?.zones, e = s.matrix.elements, out = /** @type {any} */ ({}); for (const k in zones ?? {}) { const v = zones[k], z = book?.find((/** @type {any} */ q) => q.zone === k), x = z?.at?.[0] ?? 0, y = z ? z.y1 ?? (z.at ? z.at[1] + (z.r ?? 1) : 0) : 0, d = z ? z.at?.[2] ?? ((z.z0 ?? 0) + (z.z1 ?? 0)) / 2 : 0; out[k] = v.fire > 0 && (s.split || (z && e[1] * x + e[5] * y + e[9] * d + e[13] < .4)) ? { ...v, fire: 0 } : v; } return out;
  }

  return {
    queue, ships, /** 先把背景執行緒開好（載入頁叫） */ warm() { queue.warm(); },
    /**
     * 每一格、`base.look` 之前。回傳給底座與效果用的那一格：沒有船在演就是原來那一份
     * @param {FrameInfo} f @returns {FrameInfo}
     */
    before(f) {
      const { snap } = f, t = snap.t - (1 - f.alpha) * stepSec, t1 = performance.now(); for (const u of snap.units.values()) if (u.life === 'dying' && !ships.has(u.id) && /** @type {any} */ (u).sink) meet(u, t);
      for (const [id, s] of ships) { if (!snap.units.has(id) && film?.s !== s) { hush(s); s.hulk?.close(); queue.drop(id); ships.delete(id); stir?.drop(id); } else check(s); } let units = null;
      if (film) {
        const s = film.s; if (!s.rec) { if (queue.dead) film = null; } else if (!film.ed) roll(film); if (film?.ed) {
          const was = film.f, r0 = film.r; film.f = Math.min(film.ed.dur, was + (film.hold ? 0 : f.dt)); const r = film.ed.map(film.f), jump = !!film.ed.cutIn(was, film.f); film.r = r; shift += Math.max(0, r - r0); film.since += f.dt; fire(s, was === 0 ? -1 : r0, r, jump); s.last = r;
          if (film.f >= film.ed.dur && !film.stay) { hush(s); film = null; shift = 0; first = false; } }
      }
      for (const s of ships.values()) {
        const mine = film?.ed && film.s === s; if (!s.rec || !(mine || s.seen)) { s.hulk?.hide(); continue; } s.seen = true; ready(s); const u = snap.units.get(s.id) ?? { id: s.id, unit: s.unit, group: '', side: '', pos: s.u0.pos, rot: s.u0.rot, vel: [0, 0, 0], zones: {}, parts: s.parts, aux: {}, life: 'dying', rest: null };
        const r = mine ? film.r : Math.max(0, t - s.t0); if (!units) { fake.clear(); for (const [k, v] of snap.units) fake.set(k, v); units = fake; } units.set(s.id, stand(s, /** @type {any} */ (u), Math.min(r, s.rec.dur), mine ? film.since : BLEND, true)); s.last = r; stir?.run(s, r, /** @type {any} */ (s.anchor).world(u.pos), snap.t + shift);
      }
      ms = performance.now() - t1; if (!units && !film?.ed) return f; const on = !!film?.ed;
      return { ...f, snap: /** @type {any} */ ({ ...snap, t: snap.t + shift, step: snap.step + Math.round(shift / stepSec), units: units ?? snap.units, ...(on ? { shots: NONE, player: { ...snap.player, unit: null, target: null } } : {}) }) };
    },
    /** 放映中的鏡頭；沒有在放回 null，用座位自己的 @returns {CameraIntent | null} */
    camera() {
      if (!film?.ed) return null; const e = film.view ? { ...film.eyes.view(film.view, film.f), shot: film.view, name: film.view } : film.eyes.at(film.f), W = film.s.anchor.world(), p = new Vector3().fromArray(e.pos).applyMatrix4(W), l = new Vector3().fromArray(e.look).applyMatrix4(W), cut = e.shot !== film.shot || !!film.ed.cutIn(film.f - .034, film.f); film.shot = e.shot; film.name = e.name;
      p.y = Math.max(p.y, solid.surface(p.x, p.z) + 1.5, solid.ground(p.x, p.z) + 2.5); return /** @type {any} */ ({ mode: 'cine', on: { at: [p.x, p.y, p.z] }, offset: [0, 0, 0], look: { at: [l.x, l.y, l.z] }, up: 'world', fovDeg: across(e.fovDeg), lagSec: 0, ...(cut ? { cut: true } : {}) });
    },
    /** `base.look` 之後、`base.paint` 之前：斷開的船在這裡畫 @param {FrameInfo} f `before()` 回來的那一份 */
    draw(f) {
      if (!base) return; const t1 = performance.now(); for (const s of ships.values()) {
        if (!s.seen || !s.rec || !s.hulk) continue; const p = base.poses.units.get(s.id); if (!p) continue; if (!s.split && !s.gone) { s.hulk.hide(); continue; } p.mat.makeScale(0, 0, 0); if (s.gone) { s.hulk.hide(); continue; }
        const r = Math.min(s.last, s.rec.dur), follow = f.snap.units.get(s.id), W = /** @type {any} */ (s.anchor).world(film?.s === s ? undefined : follow ? undefined : s.u0.pos); glob(s.rec, r, G6); s.hulk.frame(s.rec, r, W, p.parts, o.look?.mark?.(s.id, follow, f.snap.t), G6[5], follow && o.look?.off?.(s.id, follow));
      } ms += performance.now() - t1;
    },
    /**
     * 放這一艘的沉沒。`now`＝馬上開始；沒錄好先回 `wait`，錄好那一格自己開始。回 `no`＝設定關掉、已經在放別艘、執行緒壞了
     * @param {number} id @param {{ brief?: boolean, hold?: boolean }} [x] 沒寫 `brief`：第一次完整，之後短的 @returns {'wait' | 'play' | 'no'}
     */
    show(id, x = {}) {
      const s = ships.get(id), mode = o.mode?.() ?? 'full'; if (!s || film || mode === 'off' || (!s.rec && queue.dead)) return 'no'; queue.rank(id, -9); film = { s, ed: null, eyes: null, f: 0, r: 0, since: 0, brief: x.brief ?? (mode === 'brief' || !first), hold: false, stay: !!x.hold, view: null, shot: -1, name: '', caps: [] }; check(s); if (s.rec) roll(film); return film.ed ? 'play' : 'wait';
    },
    /** 等超過 3 秒了嗎：外殼照模擬的姿態先往下演 */ late(/** @type {number} */ id) { const t = ships.get(id)?.take; return !!t && queue.late(t); },
    /** 這一艘決定勝負：先錄它。同一步兩艘，號碼小的先 @param {number} id */ star(id) { queue.rank(id, -5 + id * 1e-6); },
    skip() { if (film) { hush(film.s); film = null; shift = 0; first = false; } },
    /** 拖到第幾秒；鏡位（null＝導演選） @param {number} f */ seek(f) { if (film?.ed) { film.f = Math.max(0, Math.min(film.ed.dur, f)); film.r = film.ed.map(film.f); film.since = f; hush(film.s); } }, eye(/** @type {string | null} */ v) { if (film) film.view = v; }, pause(/** @type {boolean} */ v) { if (film) film.hold = v; },
    /** @returns {Cine | null} */
    get cine() { if (!film) return null; let say = null; for (const c of film.caps) if (film.f >= c[0] && film.f < c[0] + c[2]) say = c[1]; return { unit: film.s.id, state: film.ed ? 'play' : 'wait', f: film.f, dur: film.ed?.dur ?? 0, brief: film.brief, from: film.s.from, shot: film.name, say }; },
    /** 時鐘要不要停：放映中而且錄好了 */ get stop() { return !!film?.ed; },
    /** 換一段、還原存檔：全部不要，下一格照快照重來 */ clear() { film = null; shift = 0; for (const s of ships.values()) { hush(s); s.hulk?.close(); } ships.clear(); queue.clear(); stir?.clear(); },
    get stat() { let draws = 0; for (const s of ships.values()) if (s.hulk && s.split) draws += s.hulk.draws; return { ships: ships.size, ms, draws, take: [...ships.values()].map(s => ({ id: s.id, from: s.from, why: s.why, ms: s.take?.ms ?? 0, slim: !!s.hulk?.slim })) }; },
    dispose() { this.clear(); hulks?.dispose(); queue.close(); },
  };

  /** 錄好了，剪好、排好鏡頭就開始 @param {any} m */
  function roll(m) {
    const { rec, shape } = m.s; m.ed = edit(rec, length(shape.lengthM, m.brief)); m.eyes = makeEyes(rec, m.ed, shape, plan(rec, m.ed, m.brief)); m.f = 0; m.r = 0; m.since = 0; ready(m.s); const caps = m.caps, seen = new Set(), whole = shape.lengthM;
    for (const g of m.ed.segs) if (g.cut && g.later >= .25) caps.push([g.f0, g.later >= 1.5 ? { key: SAY.later, n: Math.round(g.later) } : { key: SAY.soon }, 2.6]);
    for (const e of rec.ev) { const key = SAY[e.type], b = rec.bodies[e.b]; if (!key || seen.has(e.type) || (b && b.z1 - b.z0 < whole * .3 && /capsize|vertical|submerged/.test(e.type))) continue; const f = m.ed.inv(e.t); if (caps.some((/** @type {any} */ c) => Math.abs(c[0] - f) < 2.4)) continue; seen.add(e.type); caps.push([f + .2, { key }, 3]); } caps.sort((/** @type {any} */ a, /** @type {any} */ b) => a[0] - b[0]);
  }
}
const NONE = new Map(), G6 = [0, 0, 0, 0, 0, 0], E3 = new Matrix4();
/** 單位現在的橫傾（右舷往下為正）、縱傾（船頭往下為正），度 @param {{ rot: readonly number[] }} u */
export function headings(u) { const e = E3.makeRotationFromQuaternion(new Quaternion().fromArray(/** @type {any} */ (u.rot))).elements; return { heel: Math.atan2(-e[1], e[5]) * 180 / Math.PI, trim: Math.asin(Math.max(-1, Math.min(1, e[9]))) * 180 / Math.PI }; }
