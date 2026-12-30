// 爆炸與特效的入口：收模擬的事件與快照，決定演哪個、多大、多細，交給一批粒子與一批貼花畫出來。只讀，不寫回模擬。
import { GRAIN, RING_NAMES, makeGlare, makeKnob, ringOf } from './director/ration.js';
import { fallen, gather, merge, offUnit, onUnit, standing } from './director/gather.js';
import { familyOf, find, look } from './director/pick.js';
import { PARTS } from './director/parts.js';
import { measure } from './director/size.js';
import { makeDecals } from './draw/decals.js';
import { TRIS, makeGpu } from './draw/gpu.js';
import { makePool } from './draw/pool.js';
import { makeSheets } from './draw/sheets.js';
import { SOLID_TRIS, makeLight, makeSolidGpu } from './draw/solidgpu.js';
import { makeSolids, toss } from './draw/solids.js';
import { makeWreckGpu } from './draw/wreckgpu.js';
import { between, kindsOf, makeWrecks, shatter } from './draw/wrecks.js';
import { makeSea } from './sea/index.js';
import { makeNoise } from '../base/look/noise.js';
import { makeEars, makeWarm } from './audio/ears.js';
import { fuse } from './audio/layers.js';
import { loops, recipeOf } from './audio/recipes.js';
import { blend, hash, stream } from './rand.js';
export { RECIPES } from './audio/recipes.js';
/** @typedef {import('./director/types.js').Cue} Cue */
/** @typedef {import('./director/types.js').Spec} Spec */
/** @typedef {import('./director/types.js').Dose} Dose */
/** @typedef {import('./director/types.js').Part} Part */
/** @typedef {import('./director/types.js').Size} Size */
/** @typedef {import('./director/types.js').Scale} Scale */
/** @typedef {import('./director/parts.js').Ctx} Ctx */
/** @typedef {import('../public.d.ts').FxHost} FxHost */
/** 一格最多開幾個新的；一個效果最多接著叫幾層 */
const NEW = 64, DEEP = 2;
/** 被滅掉的前兆，幾秒內照原路退回去 */ const BACK = 6;
/** 爆在多深的水裡，水面上就看不到火；到不了水面的零件 */
const SUNK = new Set(['feather', 'patch', 'deep']), DRY = new Set(['flash', 'ball', 'puff', 'spark', 'chip', 'bits', 'wave', 'embers', 'lit', 'steam', 'pillar', 'column']), sunk = (/** @type {boolean} */ wet, /** @type {{ depthM?: number }} */ q, /** @type {{ band: string }} */ z) => wet && (q.depthM ?? 0) > 0 && SUNK.has(z.band);

/**
 * @typedef {{
 *   scene: any, table: Readonly<Record<string, Spec>>, defaults: any, scale: Scale, fog: any,
 *   unit?: (id: string) => any, hull?: (id: string) => any, weapon?: (id: string) => any,
 *   surface?: (x: number, z: number) => number, ground?: (x: number, z: number) => number, wind?: (x: number, y: number, z: number, out: { x: number, y: number, z: number }) => void,
 *   shared?: any, gl?: any, light?: any, lamps?: readonly any[], sound?: any, shake?: (size: number, inSec: number, sec: number) => void, buzz?: (ms: number) => void, calm?: () => { flash?: boolean, shake?: boolean, buzz?: boolean }, marks?: () => boolean,
 *   tier?: { detail: number, particles: number, tris: number, voices?: number }, world?: () => ({ fires?: any, slicks?: any, wrecks?: any } | null), ledger?: import('../public.d.ts').MemoryLedger, note?: (what: string, why: string) => void, stepSec?: number, noise?: any,
 *   sheet?: (file: string) => Promise<ArrayBuffer>, own?: { of(type: string): Readonly<Record<string, readonly number[]>> | null, show(list: readonly import('./draw/wrecks.js').Loose[]): void } }} FxOptions
 * `table`＝全部的效果檔；`unit`／`hull`／`weapon`＝查那一型的資料檔；`surface`／`ground`＝海面、地面多高；`calm`＝設定裡「閃光少一點」「晃動少一點」（晃動少＝沒有熱浪，鏡頭那一成由底座降）與「手機震動」開著嗎（沒寫＝開）；`buzz`＝手機震幾毫秒；`marks`＝這一場要不要命中提示音（沒寫＝要）；`world`＝持續的火、油、船骸（快照自己帶了 `world` 就用快照的）；`gl`＝底座的 `base.view.renderer`，給了才有互動海面，沒給的水面全部用貼花；`sheet`＝火球貼圖序列的檔名換內容，和 `gl` 兩樣都有才用，沒有就全用團塊；`own`＝底座的 `base.cuts`，給了飛機散開時畫那一架自己切好的塊，沒給、那一型沒切、還沒載到的用通用外形
 */
/** @param {FxOptions} o @returns {FxHost & { clear(): void, warm(): number, light(l: any): void, sea(s: any): void, dispose(): void, detail(t: { detail: number }): void, broken(unit: number): boolean, readonly stat: any, readonly water: import('./sea/index.js').Sea | null }} */
export function makeFx(o) {
  const { table, defaults: D, scale: K } = o, stepSec = o.stepSec ?? 1 / 60, tier = o.tier ?? { detail: 4, particles: 4000, tris: 155000 }, note = o.note ?? (() => {});
  const none = () => undefined, surface = o.surface ?? (() => 0), ground = o.ground ?? (() => -1e4), W = { x: 0, y: 0, z: 0 }, said = new Set();
  const book = { defaults: D, unit: o.unit ?? none, hull: o.hull ?? none, weapon: o.weapon ?? none, land: (/** @type {number} */ x, /** @type {number} */ z) => ground(x, z) > surface(x, z), stepSec };
  const pool = makePool(tier.particles), decals = makeDecals(Math.max(4, Math.min(96, Math.floor(tier.tris * 0.35 / TRIS.mark))));
  const sheets = o.gl && o.sheet ? makeSheets({ gl: o.gl, sheet: o.sheet, detail: tier.detail, note }) : null;
  // 雜訊大家共用一張；碎片、柱身的名額跟著片數走；互動海面照預算表三檔：13 萬、3 萬、1.5 萬個三角形，省電檔沒有
  const noise = o.noise ?? makeNoise(), sun = makeLight(), solids = makeSolids({ chips: Math.round(tier.particles / 4), towers: Math.max(8, Math.round(tier.particles / 50)), shells: 16 }), solidGpu = makeSolidGpu({ scene: o.scene, fog: o.fog, light: sun.uniforms, noise: { value: noise }, rows: solids.rows, bytes: Math.round(solids.bytes + (o.noise ? 0 : 256 * 256 * 4 * 4 / 3)), ledger: o.ledger });
  const wrecks = makeWrecks(), wreckGpu = makeWreckGpu({ scene: o.scene, fog: o.fog, light: sun.uniforms, noise: { value: noise }, rows: wrecks.rows, ledger: o.ledger }); // 飛機斷開的那幾塊
  const cells = tier.tris >= 150000 ? [256, 256] : tier.tris >= 40000 ? [256, 122] : tier.tris >= 20000 ? [192, 86] : null, sea = o.gl && o.shared && cells ? makeSea({ scene: o.scene, gl: o.gl, shared: o.shared, noise: { value: noise }, sim: cells[0], mesh: cells[1], k: K.sea, ledger: o.ledger }) : null;
  const gpu = makeGpu({ sheets, scene: o.scene, fog: o.fog, shared: o.shared, pool, marks: decals.rows, ledger: o.ledger, noise }); if (o.shared) gpu.sea(o.shared); if (o.light) { gpu.light(o.light); sun.set(o.light); }
  const knob = makeKnob(), glare = makeGlare(K.flash); let detail = tier.detail;
  const ears = makeEars({ sound: o.sound, shake: o.shake, buzz: o.buzz, scale: K, voices: tier.voices ?? 32, buzzOn: () => o.calm?.().buzz !== false, marks: o.marks ?? (() => true) }), warm = makeWarm(o.sound);

  /**
   * 正在演的一個
   * @typedef {{ spec: Spec, z: Size, q: Dose, parts: readonly Part[], light: number, t0: number, end: number, stop: number, due: number, cut: number | null, zone: string | null, at: number[], local: readonly number[] | null, unit: number | null, shot: number | null, vel: number[], dir: number[], seed: number, ring: number, hand: boolean, wet: boolean, floor: number, slope: number[], fed: Map<Part, number>, gone: number, voice: any, deep: number, key: string | null, hold: boolean, seen: { p: number[], v: number[] } }} Live
   */
  /** @type {Live[]} */ let live = []; /** @type {Map<string, Live>} */ const kept = new Map(), shots = /** @type {Map<number, number[]>} */ (new Map());
  let now = -Infinity, step = -1, eye = [0, 0, 0], fwd = [0, 0, -1], tanHalf = 0.5, real = 0, wide = 16 / 9, /** @type {any} */ snap = null, alpha = 1, born = 0;
  /** @type {{ p: readonly number[], color: readonly number[], power: number, radiusM: number, sizeM?: number, far: number }[]} */ let lamps = [];
  /** @type {Cue[]} */ const waiting = [];
  const veil = { white: 0, fog: 0, lens: 0, wide: 1 };
  const dist = (/** @type {readonly number[]} */ p) => Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]), calmOn = () => !!o.calm?.().flash;

  /** 照亮周圍幾秒：開了「閃光少一點」時一樣亮，但慢慢亮、慢慢暗，所以至少 0.8 秒 @param {number} s */
  const lit = s => (s ? Math.max(s, calmOn() ? 0.8 : 0) : 0);
  /** 那一刻從哪裡噴：釘在單位或彈上的，照它現在的位置往回推 @param {Live} L @param {number} t */
  function source(L, t) {
    const u = L.unit !== null ? snap?.units.get(L.unit) : null, s = L.shot !== null ? snap?.shots.get(L.shot) : null, back = t - now;
    if (u && L.local) { const pos = [0, 1, 2].map(i => u.prevPos ? u.prevPos[i] + (u.pos[i] - u.prevPos[i]) * alpha : u.pos[i]), p = onUnit({ pos, rot: u.rot }, L.local); L.seen = { p, v: [...u.vel] }; } else if (s) L.seen = { p: [0, 1, 2].map(i => s.pos[i] - s.vel[i] * (1 - alpha) * stepSec), v: [...s.vel] };
    else return { p: [L.at[0] + L.vel[0] * (t - L.t0), L.at[1] + L.vel[1] * (t - L.t0), L.at[2] + L.vel[2] * (t - L.t0)], v: L.vel };
    const { p, v } = L.seen; return { p: [p[0] + v[0] * back, p[1] + v[1] * back, p[2] + v[2] * back], v };
  }
  /** 打中的那艘；船身上的一點那一刻在世界的哪裡 */
  const shipOf = (/** @type {Live} */ L) => L.unit !== null && L.local ? snap?.units.get(L.unit) ?? null : null, riding = (/** @type {Live} */ L, /** @type {any} */ u, /** @type {readonly number[]} */ p, /** @type {number} */ t) => { const s = source(L, t).p, o = onUnit(u, L.local ?? [0, 0, 0], true), q = onUnit(u, p, true); return [s[0] + q[0] - o[0], s[1] + q[1] - o[1], s[2] + q[2] - o[2]]; };
  const rightOf = (/** @type {Live} */ L) => { const u = L.unit !== null ? snap?.units.get(L.unit) : null; return u ? onUnit(u, [1, 0, 0], true) : [1, 0, 0]; };
  /** @param {Live} L @param {() => number} rnd @returns {Ctx} */
  function context(L, rnd) {
    o.wind?.(L.at[0], Math.max(10, L.at[1]), L.at[2], W); const [n, s] = GRAIN[L.ring], many = n * Math.sqrt(detail / 4) * knob.now().many, fat = s * Math.min(1.5, (n / Math.max(many, 0.02)) ** 0.3), calm = calmOn() ? K.flash.calm : 1, room = L.hand ? 'own' : 'other', level = L.hand ? 3 : L.spec.priority;
    return {
      z: L.z, q: L.q, rnd, src: t => source(L, t), dir: L.dir, right: rightOf(L), wet: L.wet, floor: L.floor, slope: L.slope, wind: [W.x, W.y, W.z], many, fat, calm, near: L.ring === 0, px: L.hand ? Math.min(4, dist(L.at) * tanHalf / 200) : 0, roll: k => L.ring < 2 && sheets ? sheets.roll(k) : null, ball: !L.parts.some(p => p.p === 'ball' && p.along !== 'dir') ? null : L.spec.drive?.by === 'powder' ? 'powder' : L.z.fuel > 0.5 || L.spec.drive?.by === 'fuelKg' || L.parts.some(p => p.p === 'ball' && (p.fuel ?? 0) > 0.5) ? 'fuel' : 'he', level, until: L.due, hot: L.cut === null ? 1 : Math.max(0, 1 - (now - L.cut) / BACK),
      add: (b, r) => { if (pool.add(b, r && r !== 'own' ? r : room, r === 'own' ? level + 1 : level)) born++; } /* 指名 own 的是閃光：只有零點幾秒，擠滿時不能先讓它 */, mark: m => { decals.add({ ...m, level: Math.max(m.level, L.hand ? 3 : 1) }); },
      k: K.sea, ground: (x, z) => (L.wet ? surface(x, z) : Math.max(surface(x, z), ground(x, z))),
      sea: p => { if (!sea || !L.wet) return false; const x = p.x ?? L.at[0], z = p.z ?? L.at[2]; return sea.push({ t: now, floor: L.floor, hand: L.hand, seed: rnd(), ...p, x, z }, eye); },
      tower: t => { solids.tower(t); }, shell: s => { solids.shell(s); }, toss(x) { const b = toss({ room: level, ...x, wet: L.wet, rnd, level: this.ground }); solids.chip(b); return b; },
      wreck(x) {
        const who = L.unit ?? L.q.who; if (who !== undefined && wrecks.list.some(w => w.who === who)) return null; const own = L.unit;
        const turn = (/** @type {any} */ u) => (u.prevRot ? between(u.prevRot, u.rot, alpha) : u.rot), at = who === undefined ? null : snap?.units.get(who), jet = !!L.q.jet;
        const pose = (/** @type {number} */ t) => { const u = own === null ? null : snap?.units.get(own); return u && u.life !== 'gone' ? { p: [0, 1, 2].map(i => (u.prevPos ? u.prevPos[i] + (u.pos[i] - u.prevPos[i]) * alpha : u.pos[i]) + u.vel[i] * (t - now)), q: turn(u) } : null; };
        // 那一架自己切好的塊：記下斷開那一刻的樣子（受損、零件的角度），模擬拿掉它以後還要照著畫
        const cut = at && o.own ? kindsOf(o.own.of(at.unit), jet) : null, mine = cut && at ? { type: at.unit, names: cut.names, at: cut.at, view: { unit: at.unit, life: 'dying', vel: [0, 0, 0], parts: { ...at.parts }, zones: structuredClone(at.zones ?? {}) } } : null;
        const w = { ...shatter({ ...x, own: mine, q: at?.rot ? turn(at) : undefined, up: L.q.normal, spanM: L.q.spanM, pieces: cut?.pieces ?? L.q.pieces, jet, wind: this.wind, wet: L.wet, level, rnd, floor: this.ground, follow: own === null ? null : pose }), who }; return wrecks.add(w) ? w : null;
      },
      vents(t) { const u = shipOf(L); return u ? (L.q.vents ?? []).map(v => ({ p: riding(L, u, v.at, t), d: onUnit(u, v.dir, true), w: v.sizeM })) : []; },
      across(t) { const u = shipOf(L), h = L.q.hull; if (!u || !h) return null; const y = Math.max(1.2, h.y - 2.6), side = (/** @type {number} */ s) => ({ p: riding(L, u, [s * h.half, y, h.z], t), d: onUnit(u, [s, 0, 0], true) }); return { p: riding(L, u, [h.x < 0 ? h.half : -h.half, L.local?.[1] ?? y, h.z], t), half: h.half, f: onUnit(u, [0, 0, 1], true), sides: [side(-1), side(1)] }; },
      quick: b => pool.quick(b), quickMark: m => decals.quick(m), lamp: l => { lamps.push({ ...l, far: dist(l.p) }); }, glare: (p, sec) => { if (glare.ask(real)) glare.push(real, p * calm, sec); },
      haze: h => gpu.heat.quick(h),
      veil: (kind, v) => { veil[kind] = Math.max(veil[kind], Math.min(1, v)); },
      calmFlash(m) { if (calm < 1) return calm; const r = m / Math.max(dist(L.at) * tanHalf, 1e-3), area = Math.min(1, Math.PI * r * r / 4 / wide); return area > K.flash.screen && !glare.ask(real) ? 0.12 : 1; },
      child: (id, at, t, x) => { if (L.deep < DEEP) start({ id, at: /** @type {any} */ ([at[0], at[1], at[2]]), t, seed: blend(L.seed, Math.floor(rnd() * 1e9)), dose: { medium: L.q.medium === 'inside' ? 'skin' : L.q.medium, mat: L.q.mat, normal: L.q.normal, ...x } }, L.deep + 1); },
    };
  }

  /** 開始演一個 @param {Cue & { local?: readonly number[] | null, shot?: number | null, key?: string | null, back?: number }} c @param {number} [deep] @returns {Live | null} */
  function start(c, deep = 0) {
    const f = find(table, c.id, D.builtin); if (f.why && !said.has(c.id)) { said.add(c.id); note('效果', f.why + (f.id ? `，先用 ${f.id}` : '')); } const spec = f.spec; if (!spec) return null;
    const q = { ...c.dose }, land = book.land(c.at[0], c.at[2]); if (!q.medium) q.medium = /^(splash|leak\.slick|debris\.float|trail\.torpedo)/.test(spec.id) ? 'surface' : c.at[1] > Math.max(surface(c.at[0], c.at[2]), ground(c.at[0], c.at[2])) + 30 ? 'air' : land ? 'ground' : 'surface';
    if (!q.mat) q.mat = land ? 'soil' : 'water';
    const { name, parts: all, then } = look(spec, q), /* 那個樣子沒有火的，自己寫 lightSec: 0 */ lightSec = spec.looks?.[name]?.lightSec ?? spec.lightSec ?? 0, z = measure(spec, q, K), hold = spec.drive?.hold !== undefined, sec = c.sec === null || c.key ? c.sec ?? Infinity : c.sec ?? spec.drive?.hold ?? 0;
    const wet = q.medium === 'surface' || q.medium === 'under' || (q.medium !== 'ground' && !land), floor = wet ? surface(c.at[0], c.at[2]) : Math.max(ground(c.at[0], c.at[2]), surface(c.at[0], c.at[2])), nrm = q.normal && Math.hypot(q.normal[0], q.normal[1], q.normal[2]) > 0.5 ? [...q.normal] : [0, 1, 0];
    const flank = !!c.local && Math.abs(nrm[1]) < 0.5 /* 水線下打在船側：水貼著船側往外掀 */; let dir = wet && !flank && q.medium !== 'skin' && q.medium !== 'inside' && !hold && spec.family === 'blast' ? [0, 1, 0] : nrm; if (q.medium === 'ground' && spec.family !== 'muzzle') dir = [nrm[0] * 0.5, 0.5 + nrm[1] * 0.5, nrm[2] * 0.5]; const l = Math.hypot(dir[0], dir[1], dir[2]) || 1; dir = dir.map(v => v / l);
    // 爆在夠深的水裡：火、煙、震波、飛出來的碎片都到不了水面，只剩水的零件
    const parts = sunk(wet, q, z) ? all.filter(p => !DRY.has(p.p)) : all;
    const unit = c.unit !== undefined && (c.local || hold || spec.family === 'muzzle') ? c.unit : null, u = unit !== null ? snap?.units.get(unit) : null, long = Math.max(0, ...parts.map(p => (p.t ?? 0) + (PARTS[p.p]?.run === 'once' ? 0 : p.dur ?? 0)), !hold ? lit(lightSec) : 0);
    // 移動中的：打在船上的跟著船走；空中的跟著彈走一小段；其他釘在原地
    const vel = u ? [...u.vel] : spec.family === 'break' && q.medium === 'air' && q.vel ? [...q.vel] : [0, 0, 0], local = c.local ?? (u ? offUnit(u, c.at) : null);
    const L = /** @type {Live} */ ({ spec, z, q, parts, light: lightSec, t0: c.t, end: hold ? c.t + sec : c.t + long, stop: c.t + (hold ? sec : long), due: c.t + (hold ? sec : long), cut: null, zone: c.zone ?? null, at: [...c.at], local, unit, shot: c.shot ?? null, vel, dir, seed: blend(c.seed, hash(spec.id)), ring: 0, hand: !!c.hand, wet, floor, slope: q.medium === 'ground' ? nrm : [0, 1, 0], fed: new Map(), gone: 0, voice: null, deep, key: c.key ?? null, hold, seen: { p: [...c.at], v: vel } });
    L.ring = ringOf(dist(c.at), z.L, detail, L.hand || deep === 0 && spec.priority === 3 && z.L >= 300, K.rings, knob.now().reach);
    parts.forEach((p, i) => { const k = PARTS[p.p]; if (!k) { note('效果', `${spec.id} 有不認得的零件 ${p.p}`); return; } if (k.run === 'once') k.make(context(L, stream(blend(L.seed, i + 1))), p, c.t + (p.t ?? 0), 0, i); else L.fed.set(p, c.back ? -c.back : 0); });
    say(L); if (deep < DEEP) for (const id of then) start({ ...c, id, key: null, sec: undefined, seed: blend(L.seed, 77) }, deep + 1);
    if (L.end > c.t) live.push(L); return L;
  }

  /** 出聲與震動：先排隊，照音速走到鏡頭才出來。自己坐的那一台被打中立刻晃 @param {Live} L */
  function say(L) {
    const { spec, q, z } = L, id = spec.sound ? recipeOf(spec.sound, z.S) : '', me = snap?.player?.unit ?? null, mine = me !== null ? snap?.units.get(me) : null, felt = !!spec.shake && L.deep < 2;
    const own = !!mine && (L.unit === me || q.medium !== 'air' && Math.hypot(mine.pos[0] - L.at[0], mine.pos[1] - L.at[1], mine.pos[2] - L.at[2]) < 4), sea = q.medium === 'surface' || q.medium === 'under', sunk = q.medium === 'under' || q.medium === 'surface' && (q.depthM ?? 0) > 0.5;
    const w = { t: L.t0, at: L.at, own: false, hand: L.hand, prio: spec.priority, gain: L.deep ? 0.6 : 1, pitch: 0.93 + (L.seed % 97) / 97 * 0.14, noise: null, ballM: 0 };
    // 爆炸自己有「屑」那一層，跟著演的碎片不再出聲
    if (id && !loops(id) && !(L.deep && spec.sound === 'crackle')) ears.add({ ...w, noise: { name: spec.sound ?? '', S: z.S, wet: sea || sunk, sunk, air: q.medium === 'air', mat: q.mat, plumeM: z.plumeM, waitSec: z.waitSec, periodSec: z.periodSec } });
    if (felt) ears.add({ ...w, own, ballM: z.ballM });
  }
  /** 一直響的：火越大越響；快爆的嘶聲跟著倒數走 */
  function hum() {
    const list = []; for (const L of live) { const id = L.hold && L.spec.sound && now >= L.t0 && now < L.stop ? recipeOf(L.spec.sound, L.z.S) : ''; if (id && loops(id)) list.push({ id, d: dist(L.seen.p), at: L.at, unit: L.unit ?? undefined, holder: L, ...(L.spec.id === D.events['cookoff-start']?.[0] ? fuse(L.stop - now) : { gain: L.q.fire === undefined ? 1 : 0.35 + 0.65 * L.q.fire, pitch: 1 }) }); }
    ears.hum(list, live);
  }
  /** 往前走到現在：一直冒的補上這一格該出生的，撐著的重畫 @param {Live} L */
  function run(L) {
    const here = source(L, now).p; if (L.key) L.at = here; if (L.unit !== null || L.shot !== null) { L.floor = L.wet ? surface(here[0], here[2]) : Math.max(surface(here[0], here[2]), ground(here[0], here[2])); }
    if (!L.hand && L.hold) L.ring = ringOf(dist(here), L.z.L, detail, false, K.rings, knob.now().reach);
    if (L.key && L.unit !== null) { const u = snap?.units.get(L.unit); if (u && L.q.normal) L.dir = onUnit(u, L.q.normal, true); }
    L.parts.forEach((p, i) => {
      const k = PARTS[p.p]; if (!k || k.run === 'once') return; const from = L.t0 + (p.t ?? 0), to = Math.min(L.stop, p.dur ? from + p.dur : Infinity); if (now < from && !(L.fed.get(p) ?? 0)) return;
      if (k.run === 'hold') { if (now <= to) k.make(context(L, stream(blend(L.seed, i + 1))), p, now, now - from, i); return; }
      let rate = Math.max(0.2, (p.rate ?? k.rate ?? 8) * Math.max(0.12, GRAIN[L.ring][0]) * Math.sqrt(detail / 4) * knob.now().many), gap = 0;
      // 拖在後面的一條：飛得快就噴得密一點，還是接不起來的由每一團放大補滿
      if (p.p === 'ribbon' || p.p === 'streakfoam' || k.trail) { const v = source(L, now).v, sp = Math.hypot(v[0], v[1], v[2]); rate = Math.min(rate * 4, Math.max(rate, sp / 2)); gap = sp / rate; } let last = L.fed.get(p) ?? 0; if (last > Math.min(now, to) - from) return;
      // 太久沒畫（切到背景、跳過一段）：看不到的那一截不補
      if (now - from - last > 60) last = now - from - 60; let n = 0; for (; from + last <= Math.min(now, to) && n < 400; n++, last += 1 / rate) { const t = from + last; k.make({ ...context(L, stream(blend(L.seed, Math.round(last * 1000) * 31 + i))), gap, every: 1 / rate }, p, t, last, n); } L.fed.set(p, last);
    });
    const sec = lit(L.light); if (!sec || now < L.t0 || sunk(L.wet, L.q, L.z)) return; const age = now - L.t0;
    if (!L.hold && age < sec) { const k = calmOn() ? Math.min(1, age / 0.3, (sec - age) / 0.4) : (1 - age / sec) ** 1.5; lamps.push({ p: [here[0], here[1] + L.z.ballM * 0.4, here[2]], color: [1, 0.62, 0.3], power: 60 * Math.max(L.z.ballM, 0.5) ** 2 * k, radiusM: Math.min(3000, 60 * L.z.S), sizeM: L.z.ballM * 1.2, far: dist(here) / (L.hand ? 4 : 1) }); }
    else if (L.hold && L.spec.family === 'fire' && (L.q.fire ?? 0.7) > 0.35) { const k = calmOn() ? 0.85 : 0.75 + 0.25 * Math.sin(now * 13 + L.seed % 7) * Math.sin(now * 7.7), r = L.q.sizeM ?? L.z.ballM * 2; lamps.push({ p: [here[0], here[1] + r, here[2]], color: [1, 0.5, 0.18], power: 26 * r * r * k * (L.q.fire ?? 0.7), radiusM: Math.min(1500, r * 40), sizeM: r * 0.8, far: dist(here) }); }
  }
  function clear() { for (const L of live) L.voice?.stop(0.1); live = []; kept.clear(); shed.clear(); shots.clear(); ears.clear(); pool.clear(); decals.clear(); solids.clear(); wrecks.clear(); o.own?.show(wrecks.loose); sea?.clear(); lamps = []; glare.clear(); now = -Infinity; step = -1; for (const l of o.lamps ?? []) l.intensity = 0; gpu.frame(0, 0, 0, eye, { white: 0, fog: 0, lens: 0, wide }, [], false); solidGpu.frame({ chips: 0, towers: 0, shells: 0 }, eye); wreckGpu.frame(0, eye); }

  /** 這一格收到的開演：等鏡頭定了才開，遠近才算得對。近的先開；同一座幾秒內回報兩次的大爆炸只演一次 */
  function open() {
    if (!waiting.length) return; const cues = waiting.splice(0).sort((a, b) => +!!b.hand - +!!a.hand || dist(a.at) - dist(b.at));
    for (const c of merge(cues, NEW)) { if (familyOf(c.id) === 'blast' && c.unit !== undefined && live.some(L => L.unit === null && L.spec.id === c.id && L.gone === c.unit && Math.abs(L.t0 - c.t) < 1)) continue; const L = start(c); if (L && c.unit !== undefined) L.gone = c.unit; }
  }
  /** 火沉到水裡就熄，那一刻冒一陣白汽 @param {Live} L */
  function douse(L) { const p = L.seen.p, y = surface(p[0], p[2]); if (L.spec.family === 'fire' && L.spec.id !== 'fire.aircraft' && L.unit !== null && p[1] < y + 1) start({ id: 'leak.steam', at: [p[0], y + 0.2, p[2]], t: now, seed: blend(L.seed, 5), sec: 5, dose: { sizeM: Math.min(10, (L.q.sizeM ?? 5) * 0.8), medium: 'surface', mat: 'water' } }, 1); }
  /** 會掉的零件：哪一艘已經掉了哪幾件。第一次看到、還原存檔的時候只記下來，不補演 */ const shed = /** @type {Map<number, Set<string>>} */ (new Map());
  function drops(/** @type {any} */ s) {
    for (const id of shed.keys()) if (!s.units.has(id)) shed.delete(id);
    for (const u of s.units.values()) { const h = book.hull(u.unit); if (!h?.drops) continue; const off = fallen(h, u.zones), had = shed.get(u.id); if (!had) { shed.set(u.id, new Set(off)); continue; }
      for (const n of off) if (!had.has(n)) { had.add(n); const d = h.drops[n], long = Math.hypot(d.hi[0] - d.lo[0], d.hi[1] - d.lo[1], d.hi[2] - d.lo[2]), at = onUnit(u, d.at); start({ id: 'debris.steel', at, t: now, seed: blend(hash(n), u.id), dose: { how: 'drop', sizeM: Math.max(0.8, Math.min(24, long)), normal: onUnit(u, d.fall ?? [d.at[0] < 0 ? -0.6 : 0.6, 0.8, 0], true), vel: u.vel, medium: 'skin', mat: 'steel' } }); }
      if (off.length < had.size) shed.set(u.id, new Set(off)); }
  }
  /** 照快照把「會一直冒的」對齊：多的收掉，少的長出來（從現在往回補，不從零開始冒） @param {any} s */
  function settle(s) {
    drops(s); const want = standing(s, book, o.world?.() ?? null);
    for (const [k, L] of kept) { const w = want.get(k); if (!w || w.id !== L.spec.id) { L.stop = Math.min(L.stop, now); L.end = L.stop; kept.delete(k); douse(L); } }
    for (const [k, w] of want) {
      const L = kept.get(k); if (L) { if (w.dose.hurt !== undefined) L.q.hurt = w.dose.hurt; if (w.dose.fire !== undefined) { const f = L.q.fire ?? 0; L.q.fire = f + (w.dose.fire - f) * 0.08; } if (w.at && L.unit === null && L.shot === null) L.at = [...w.at]; continue; }
      const u = w.unit !== undefined ? s.units.get(w.unit) : null, at = w.at ?? (u && w.local ? onUnit(u, w.local) : s.shots.get(w.shot)?.pos); if (!at) continue;
      const made = start({ id: w.id, at: /** @type {any} */ ([at[0], at[1], at[2]]), t: now, seed: hash(k), unit: w.unit, local: w.local ?? null, shot: w.shot ?? null, key: k, sec: w.sec ?? null, dose: { ...w.dose }, back: w.shot !== undefined || step < 0 || s.step - step > 120 ? w.shot !== undefined ? 0 : 40 : 0 }); if (made) { kept.set(k, made); if (!live.includes(made)) live.push(made); }
    }
  }

  return {
    onEvents(evs, s) {
      snap = s; ears.mark(/** @type {any[]} */ (evs).filter(e => e.kind === 'hit' && e.hand && e.impact).map(e => e.impact.result)); waiting.push(...gather(evs, s, book, id => shots.get(id))); if (now === -Infinity) now = s.t - stepSec; pool.at(now);
      // 前兆自己不決定爆：取消了就慢慢退回去，真的爆了就立刻讓給爆炸
      const omen = D.events['cookoff-start'][0]; for (const e of /** @type {any[]} */ (evs)) { const off = e.kind === 'cookoff-cancel', bang = e.data?.source === 'cookoff'; if (!off && !bang) continue; const who = e.target ?? e.who, zone = e.data?.zone ?? null;
        for (const L of live) if (L.spec.id === omen && L.unit === who && (zone === null || L.zone === null || L.zone === zone) && L.cut === null) { if (off) { L.cut = now; L.stop = L.end = now + BACK; } else L.stop = L.end = Math.min(L.stop, now); } }
    },
    frame(f, cam) {
      const s = f.snap, t = s.t - (1 - f.alpha) * stepSec; if (t < now - 0.5) clear(); snap = s; alpha = f.alpha; now = t; real += f.dt; eye = [cam.pos[0], cam.pos[1], cam.pos[2]]; fwd = onUnit({ pos: [0, 0, 0], rot: /** @type {any} */ (cam.rot) }, [0, 0, -1]); tanHalf = Math.tan(cam.fovDeg * Math.PI / 360); const cv = typeof innerWidth === 'number' ? innerWidth / Math.max(1, innerHeight) : 16 / 9; wide = cv;
      pool.at(now); open(); if (s.step !== step) { settle(s); step = s.step; shots.clear(); for (const x of s.shots.values()) shots.set(x.id, [...x.pos]); }
      lamps = []; veil.white = veil.fog = veil.lens = 0; veil.wide = wide; for (const L of live) run(L); live = live.filter(L => { const on = now < L.end || (L.key !== null && kept.get(L.key) === L); if (!on && L.voice) { L.voice.stop(0.4); L.voice = null; } return on; }); hum(); ears.frame({ now, dt: f.dt, ear: eye, water: cam.medium === 'water', rate: s.rate ?? 1 });
      for (const m of sea?.frame(now) ?? []) decals.add(m); solidGpu.frame(solids.draw(now, eye), eye); for (const w of wrecks.list) if (w.own && !o.own?.of(w.own.type)) w.own = null; /* 記憶體不夠，那一型的塊被收走：換回通用外形 */ wreckGpu.frame(wrecks.draw(now, eye), eye); o.own?.show(wrecks.loose);
      veil.white = Math.max(veil.white, glare.level(real)); const n = pool.draw(now, eye, fwd), m = decals.draw(now, eye);
      // 會動的光：名額固定，只搬位置與強度
      lamps.sort((a, b) => b.power / (b.far * b.far + 400) - a.power / (a.far * a.far + 400)); gpu.frame(n, m, now, eye, veil, lamps, detail >= 1 && knob.now().many > 0.6 && !o.calm?.().shake); (o.lamps ?? []).forEach((l, i) => { const x = lamps[i]; if (!x) { l.intensity = 0; return; } l.position.set(x.p[0], x.p[1], x.p[2]); l.color.setRGB(x.color[0], x.color[1], x.color[2]); l.intensity = x.power; l.distance = x.radiusM; });
    },
    play(id, at, x = {}) {
      const u = x.unit !== undefined ? snap?.units.get(x.unit) : null, h = u ? book.hull(u.unit) : null, p = u && x.point ? h?.points?.[x.point] ?? h?.muzzles?.[x.point] : null, where3 = p ? onUnit(u, p.at) : at; if (now === -Infinity) now = snap?.t ?? 0; pool.at(now);
      const L = start({ id, at: /** @type {any} */ ([where3[0], where3[1], where3[2]]), t: now, seed: x.seed ?? hash(id + where3.map(v => Math.round(v)).join()), unit: x.unit, local: p?.at ?? null, sec: x.sec, dose: { chargeKg: x.chargeKg, sizeM: p?.sizeM, normal: u && p?.dir ? onUnit(u, p.dir, true) : undefined, .../** @type {any} */ (x).dose } });
      return { stop() { if (L) { const on = L.stop > now; L.stop = Math.min(L.stop, now); L.end = L.stop; if (on) douse(L); } } };
    },
    /** 這一架散開了嗎：散開以後，原來那一架的模型要收起來，由殘骸接手 @param {number} unit */ broken: unit => wrecks.list.some(w => w.who === unit),
    knob, get cost() { const c = solids.stat; return { particles: pool.stat.live, tris: pool.stat.live * TRIS.bit + decals.stat.live * TRIS.mark + c.chips * SOLID_TRIS.chip + c.towers * SOLID_TRIS.tower + c.shells * SOLID_TRIS.shell + (wrecks.stat.live - wrecks.stat.own) * wreckGpu.tris + (sea?.tris ?? 0), draws: gpu.draws + solidGpu.draws + wreckGpu.draws + (sea?.draws ?? 0) }; },
    /** 載入頁叫到回 0 為止：先把聲音算好，一次一份，第一次爆炸才不會卡 */ warm,
    /** 換一段、還原存檔：全部收掉，下一格照狀態重新長出來 */ clear() { waiting.length = 0; clear(); },
    /** @param {any} l `world.light` */ light(l) { gpu.light(l); sun.set(l); }, /** @param {any} s `world.shared` */ sea: s => gpu.sea(s),
    /** 換畫質檔的細節（片數名額要重開才會變） @param {{ detail: number }} t */ detail(t) { detail = t.detail; },
    get stat() { return { live: live.length, born, bits: pool.stat, marks: decals.stat, flashes: glare.stat, solids: solids.stat, wrecks: wrecks.stat, sea: sea?.win ?? null, sent: gpu.sent, rolls: [...(sheets?.ready ?? [])], loading: !!sheets?.busy, haze: gpu.heat.live, bytes: gpu.bytes + solids.bytes + wreckGpu.bytes + (sea?.bytes ?? 0), rings: live.map(L => RING_NAMES[L.ring]), white: veil.white, ears: ears.stat }; },
    /** 互動海面本身：測試讀數字用，沒有就是 null */ get water() { return sea; },
    dispose() { clear(); gpu.dispose(); solidGpu.dispose(); wreckGpu.dispose(); sea?.dispose(); if (!o.noise) noise.dispose(); },
  };
}
