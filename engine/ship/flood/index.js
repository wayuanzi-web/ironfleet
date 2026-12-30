// 船的浮沉：模擬裡唯一的一份。鎖三自由度（下沉、橫傾、縱傾），每秒 20 次；水平怎麼走由船的行為算。用法、量到的耗時見 README.md。
import { makePhysics } from './phys.js';
import { toPhys, tune, FULL_FIRE, HULL_AIR_WAIT_SEC } from './data.js';

const D2R = Math.PI / 180, REST = { speed: .2, sec: 10, flow: 1e-4 }, FIRE = { bomb: 1 / 3, missile: 4 / 9 }, WARN = 40;
/** 破口種類：水線下爆炸、近失、舷側（照寫的高度開洞）、甲板 @typedef {'underwater' | 'near' | 'side' | 'deck'} HoleKind */
/** @typedef {number | readonly [number, number, number]} Depth 水深（公尺）；三格＝船首、舯、船尾 */
/**
 * 一艘船的浮沉。除了 `sink`（那一種船的資料，不會變）都是純資料。`S`＝null 是完好，不算也不佔空間
 * @typedef {{ sink: any, tuned: any, set: ReturnType<typeof tune>, S: any, t: number, hold: number, dyingAt: number, rest: null | 'aground' | 'settled' | 'capsized', still: number, was: number, under: boolean, news: { kind: string, [k: string]: any }[] }} Flood
 */

/** 每一場自己叫一次。同一種船的靜態資料只算一次。`hz`＝每秒幾小步，遊戲裡一律 20；60 只給測試和經典版比 @param {{ hz?: number }} [opt] */
export function makeFlood({ hz: HZ = 20 } = {}) {
  const DT = 1 / HZ, kinds = new WeakMap();
  /** @param {any} sink */
  const kind = sink => { let P = kinds.get(sink); if (!P) { P = makePhysics(toPhys(sink), { hz: HZ }); kinds.set(sink, P); } return P; };

  /** 開一艘。沒有沉沒資料就丟例外，不拿別艘頂 @param {any} sink `tables.sinks[兵器]` @param {any} [tuned] 分隊的 `more.sink`（十二格） @param {{ initial?: any, from?: any }} [start] `initial`＝開場狀態；`from`＝上一段的 `wounds()` @returns {Flood} */
  function create(sink, tuned = {}, start = {}) {
    const { initial, from } = start;
    if (!sink) throw Error('浮沉：這種船沒有沉沒資料（sink.json）'); kind(sink);
    const s = /** @type {Flood} */ ({ sink, tuned, set: tune(sink, tuned), S: null, t: 0, hold: 0, dyingAt: -1, rest: null, still: 0, was: 0, under: false, news: [] });
    if (from) heal(s, from); if (initial?.flood?.length || initial?.heelRad || initial?.trimRad || initial?.heelDeg || initial?.trimDeg) begin(s, initial);
    return s;
  }
  /** @param {Flood} s */
  const open = s => { if (!s.S) s.S = kind(s.sink).init(s.set.o, []); s.rest = null; s.still = 0; return s.S; };

  /** 開一個洞。`local`＝［右、上（離設計水線）、後］。水線下的會照同一處中過幾次打穿內側隔壁 @param {Flood} s @param {{ local: readonly number[], areaM2?: number, kind?: HoleKind }} h */
  function hole(s, { local: [x, y, z], areaM2, kind: k = 'underwater' }) {
    const P = kind(s.sink), S = open(s), low = P.M.YK[P.strip(z)] + .5, ex = { A: areaM2, cold: true, y: /** @type {number | undefined} */ (undefined) };
    if (k === 'underwater') { if (y < 0) ex.y = Math.max(low, y); P.hit(S, 'torp', x, y, z, ex); } else if (k === 'near') P.hit(S, 'near', x, y, z, { ...ex, y: Math.max(low, Math.min(y, -3)) });
    else if (k === 'side') P.hit(S, 'agm', x, y, z, ex); else P.hit(S, 'bomb', x, 1e3, z, ex);
  }
  /** 船上起火。`heat`＝有多旺，1＝自己一個就能在 `burnSec` 秒燒爆旁邊的彈藥庫。反注水跟著變慢 @param {Flood} s @param {{ local: readonly number[], heat?: number, by?: 'bomb' | 'missile', sec?: number }} f */
  function fire(s, { local: [x, y, z], heat, by = 'bomb', sec }) {
    const P = kind(s.sink), S = open(s), b = P.bodyAtZ(S, z); if (!b) return;
    const F = { x, y, z, s: (heat ?? FIRE[by]) * FULL_FIRE, tf: S.tf + (sec ?? s.set.burnSec * 1.5) * s.set.o.tc, b: b.id }, near = (/** @type {any} */ f, /** @type {any} */ m) => { const d = f.z < m[1] ? m[1] - f.z : f.z > m[2] ? f.z - m[2] : 0; return d < 15 ? 1 / (1 + d / 6) : 0; };
    for (const m of P.MAGS) { const w = near(F, m); if (w <= 0) continue; let sum = 0; for (const f of S.F) sum += f.s * near(f, m); F.s = Math.max(0, Math.min(F.s, (FULL_FIRE - sum) / w)); }   // 旁邊再多火也不會更快
    S.F.push(F); S.burn = S.t + s.set.pumpSec;
  }
  /** 一發打在砲塔上。算進「直接」的兵器夠多就開始倒數。`magazine`＝那座砲塔的彈藥庫，沒給就看打在哪一座上面 @param {Flood} s @param {{ by: string, magazine?: string | null, local?: readonly number[] }} h @returns {string | null} 打到哪一座 */
  function strike(s, { by, magazine, local }) {
    const P = kind(s.sink), d = s.set.direct; let k = P.MAGS.findIndex((/** @type {any} */ m) => m[0] === magazine);
    if (k < 0 && local) { const T = P.TUR.find((/** @type {any} */ t) => Math.hypot(local[0] - t[1], local[2] - t[3]) <= t[5]); if (T) k = P.MAGS.findIndex((/** @type {any} */ m) => m[3] === T[0]); }
    if (k < 0) return null; if (!d.on || !d.by.includes(by)) return P.MAGS[k][0];
    const S = open(s), g = S.MG[k]; g.n += 1; if (g.n >= d.hits && !g.st && g.tT < 0) { g.tT = S.t + d.sec; g.cause = 'direct'; s.news.push({ kind: 'cookoff-start', magazine: g.id, sec: d.sec, why: 'direct' }); }
    return g.id;
  }

  /** 核心每秒 60 步，浮沉每 3 步輪一次；`slot`＝單位編號，各船錯開 @param {number} coreStep @param {number} slot @param {number} [stepSec] */
  const due = (coreStep, slot, stepSec = 1 / 60) => (coreStep + slot) % Math.round(DT / stepSec) === 0;
  /** 走一小步（1/20 秒），輪到（`due`）才叫。坐底停穩、沉到看不見以後不再算 @param {Flood} s @param {Depth} depth */
  function step(s, depth) {
    s.t += DT; const S = s.S; if (!S || s.rest || s.under) return;
    const P = kind(s.sink); if (typeof depth === 'number' ? !(depth >= 0) : !(depth?.length === 3)) throw Error('浮沉：水深要由世界給'); S.sea = depth; P.step(S);
    heard(s, S); if (s.dyingAt < 0) judge(s, P, S); else if (s.t - s.dyingAt > HULL_AIR_WAIT_SEC) bleed(P, S); lie(s, P, S);
  }
  /** 沉沒中的判定：甲板入水而且進水夠多、或傾斜太多，連續幾秒；斷裂、殉爆當場成立 @param {Flood} s @param {any} P @param {any} S */
  function judge(s, P, S) {
    const j = s.set.judge, b = P.main(S), over = !b || Math.abs(P.roll(b)) > j.capsizeDeg || (P.floodT(S) >= j.floodT && P.deckUnder(S));
    s.hold = over ? s.hold + DT : Math.max(0, s.hold - DT / 2); if (S.magN || S.B.length > 1 || (S.cr && S.cr.c >= j.crack) || s.hold > j.holdSec) s.dyingAt = s.t;
  }
  /** 整艘沒斷、封著空氣浮很久的，開始漏氣。碰到底的不算，照舊留著當障礙 @param {any} P @param {any} S */
  function bleed(P, S) { const b = P.main(S); if (b?.kind === 'hull' && b.la < 0 && b.bt <= 0) b.la = S.t; }
  /** 觸底而且停住 10 秒、也不再進水：就擱在那裡，留著當障礙。水還不多的算擱淺（`aground`），照樣能打 @param {Flood} s @param {any} P @param {any} S */
  function lie(s, P, S) {
    let all = true, deep = true; for (const b of S.B) if (b.alive === 1 && b.kind !== 'turret') {
      if (b.bt <= 0 || Math.hypot(b.V[0], b.V[1], b.V[2]) >= REST.speed || Math.hypot(b.W[0], b.W[1], b.W[2]) >= .02) all = false;
      if (b.X[1] > -60 - P.D.half * Math.abs(b.R[5]) || b.sub < .995) deep = false; else if (S.B.length > 1 && !S.J.length && S.cr?.b !== b.id) b.alive = 2;   // 斷成幾截的，先沉到看不見的那一截停在原地不再算，等其他截
    }
    if (deep) { s.under = true; return; } if (!all) { s.still = 0; s.was = -1; return; }
    const w = P.floodT(S); if (s.was < 0 || w - s.was > REST.flow * P.D.mass * REST.sec) { s.was = w; s.still = 0; }
    s.still += DT; if (s.still >= REST.sec) { const b = P.main(S); s.rest = b.R[4] < .5 ? 'capsized' : s.dyingAt < 0 && w < s.set.judge.floodT ? 'aground' : 'settled'; s.news.push({ kind: 'bottom', rest: s.rest }); }
  }
  /** 物理的事件 → 給核心的消息 @param {Flood} s @param {any} S */
  function heard(s, S) {
    for (const e of S.ev) {
      if (e.type === 'capsize') s.news.push({ kind: 'capsize', side: e.roll < 0 ? 'port' : 'starboard' }); else if (e.type === 'crackStart') s.news.push({ kind: 'crack', z: e.z });
      else if (e.type === 'split') s.news.push({ kind: 'break', z: e.z }); else if (e.type === 'mag') s.news.push({ kind: 'cookoff', magazine: e.id, why: e.cause, tons: e.yield, local: e.lp }); else if (e.type === 'cancel') s.news.push({ kind: 'cookoff-cancel', magazine: e.id });
      else if (e.type === 'submerged') s.news.push({ kind: 'submerge' }); else if (e.type === 'lightsOut') s.news.push({ kind: 'power-off', why: e.cause });
    }
    S.ev.length = 0;
    for (const g of S.MG) {   // 火快燒到了：先說一聲；滅了收回
      if (g.st || g.tT >= 0) continue; const left = g.rate > 0 ? (S.o.heatMax - g.heat) / g.rate : Infinity;
      if (!g.warn && left <= WARN) { g.warn = 1; s.news.push({ kind: 'cookoff-start', magazine: g.id, sec: left, why: 'fire' }); } else if (g.warn && left === Infinity) { g.warn = 0; s.news.push({ kind: 'cookoff-cancel', magazine: g.id }); }
    }
  }

  /**
   * 現在的樣子。`heel` 弧度、右舷向下為正；`trim` 弧度、船頭向上為正；`sink`＝整艘比原來低幾公尺 @param {Flood} s @param {any} [out] 重複用同一個就不配置記憶體
   * @returns {{ heel: number, trim: number, sink: number, floodT: number, leftT: number, rightT: number, state: 'ok' | 'afloat' | 'dying' | 'under' | 'aground' | 'settled' | 'capsized', power: boolean, counterLeftM3: number, burning: boolean }}
   */
  function pose(s, out = {}) {
    const S = s.S, o = out; o.heel = o.trim = o.sink = o.floodT = o.leftT = o.rightT = 0; o.state = 'ok'; o.power = true; o.counterLeftM3 = s.set.o.cfMax; o.burning = false; if (!S) return o;
    const P = kind(s.sink), b = P.main(S); if (b) { const R = b.R, g = b.gc; o.heel = P.roll(b) * D2R; o.trim = -P.trim(b) * D2R; o.sink = R[3] * g[0] + R[4] * g[1] + R[5] * g[2] - b.X[1]; }
    o.floodT = P.floodT(S); o.leftT = P.sideT(S, -1); o.rightT = P.sideT(S, 1); o.power = !!S.pw; o.counterLeftM3 = Math.max(0, s.set.o.cfMax - S.cfV); o.burning = S.F.length > 0;
    o.state = s.rest ?? (s.under ? 'under' : s.dyingAt >= 0 ? 'dying' : 'afloat'); return o;
  }

  // ── 存檔與複製 ──
  /** 純資料，不含那一種船的資料；沒受傷的只有幾個數字 @param {Flood} s */
  const save = s => { const { sink, set, ...rest } = s; return structuredClone(rest); };
  /** @param {any} json `save()` 的輸出 @param {any} sink 同一種船的資料 @returns {Flood} */
  function restore(json, sink) { const { S } = json; return /** @type {Flood} */ ({ ...structuredClone({ ...json, S: null }), sink, set: tune(sink, json.tuned), S: S && kind(sink).revive(S) }); }
  /** @param {Flood} s @returns {Flood} */
  const copy = s => ({ ...s, news: [], S: s.S && kind(s.sink).revive(s.S) });

  // ── 從指定的樣子開始 ──
  /** 水不流、泵不動，只讓船浮到穩。`heel`、`trim`（度，右、船頭向下為正）有給就一邊加水一邊湊 @param {Flood} s @param {number | null} heel @param {number | null} trim */
  function balance(s, heel, trim) {
    const P = kind(s.sink), S = open(s), z = S.o.rollZ, b = S.B[0]; S.o.still = 1; S.o.rollZ = 1; let calm = 0;
    for (let n = 0; n < 12000 && calm < 40; n++) {
      P.step(S); let off = 0; if (heel !== null) off += add(P, S, heel - P.roll(b), 'side'); if (trim !== null) off += add(P, S, trim - P.trim(b), 'end');
      calm = off < .1 && Math.hypot(b.V[1], b.W[0] * 60, b.W[2] * 20) < .004 ? calm + 1 : 0;
    }
    S.o.still = 0; S.o.rollZ = z; S.ev.length = 0; S.t = S.tf = 0; S.lsF = P.roll(b);
  }
  /** 往要傾的那一邊加水，或從那一邊抽掉 @param {any} P @param {any} S @param {number} err 度 @param {'side' | 'end'} way @returns {number} 還差幾度 */
  function add(P, S, err, way) {
    const want = Math.max(-1, Math.min(1, err / 3)) * P.D.mass * 2e-4; let best = null, most = 2;
    for (const c of S.C) {   // 傾斜用兩舷的艙、縱傾用兩端的艙，先裝空的；水位以上的艙不用
      if (c.kind === 'up' || c.holed) continue; const at = way === 'side' ? c.side : Math.abs(c.z0 + c.z1) < P.D.half * .9 ? 0 : -Math.sign(c.z0 + c.z1); if (!at) continue; const fill = c.Vw / c.cap;
      if (at === Math.sign(want) && fill < .98 && fill < most) { most = fill; best = c; }
    }
    if (best && Math.abs(err) > .02) { best.Vw = Math.min(best.cap, best.Vw + Math.abs(want)); best.Va0 = Math.max(0, best.cap - best.Vw); }
    return Math.abs(err);
  }
  /** @param {Flood} s @param {any} v 開場狀態 */
  function begin(s, v) {
    const S = open(s), d = (/** @type {string} */ k) => v[k + 'Deg'] ?? (v[k + 'Rad'] ?? 0) / D2R, heel = d('heel'), trim = d('trim');
    for (const { zone, frac } of v.flood ?? []) { const l = S.C.filter((/** @type {any} */ c) => c.zn === zone || c.id === zone); if (!l.length) throw Error(`浮沉：${s.sink.id} 沒有艙 ${zone}`); for (const c of l) { c.Vw = c.cap * frac; c.Va0 = c.cap - c.Vw; c.holed = 1; } }
    balance(s, heel || null, trim ? -trim : null); const b = kind(s.sink).main(S); if (Math.abs(kind(s.sink).roll(b)) > 2.5) S.cfV = s.set.o.cfMax;   // 還歪著，就是反注水已經用完
  }
  /** 開場的樣子站不站得住：靜止幾秒，傾斜變幾度。3 度以上要在資料寫 `unstable` @param {Flood} s @param {number} [sec] */
  function drift(s, sec = 60) { if (!s.S) return 0; const c = copy(s), P = kind(s.sink), a = P.roll(P.main(c.S)); for (let n = 0; n < sec * HZ; n++) step(c, 1e4); const b = P.main(c.S); return b ? Math.abs(P.roll(b) - a) : 180; }

  // ── 帶到下一段 ──
  /** 傷口：哪一艙有多少水、洞、破掉的隔壁。放進結果的 `flood`，下一段用 `from` 接回來 @param {Flood} s */
  function wounds(s) {
    const S = s.S; if (!S) return null; if (S.B.length > 1) return { gone: true };
    const L0 = kind(s.sink).init(s.set.o, []).L, r = (/** @type {number} */ v) => +v.toFixed(3);
    return { floodT: r(kind(s.sink).floodT(S)), water: Object.fromEntries(S.C.filter((/** @type {any} */ c) => c.Vw > .01).map((/** @type {any} */ c) => [c.id, r(c.Vw)])), open: S.C.filter((/** @type {any} */ c) => !c.sealed && c.kind !== 'up').map((/** @type {any} */ c) => c.id),
      holes: S.H.filter((/** @type {any} */ h) => h.k !== 'open').map((/** @type {any} */ h) => [S.C[h.c].id, r(h.x), r(h.y), r(h.z), r(h.A), h.k]), walls: S.L.flatMap((/** @type {any} */ l, /** @type {number} */ i) => (l.A !== L0[i].A || l.f ? [[i, l.A, l.f]] : [])), keel: S.dmg.flatMap((/** @type {number} */ d, /** @type {number} */ i) => (d < 1 ? [[i, r(d)]] : [])),
      pumped: r(S.cfV), power: S.pw, turrets: S.MG.map((/** @type {any} */ g) => g.n), places: S.hitN };
  }
  /** @param {Flood} s @param {any} w */
  function heal(s, w) {
    if (w.gone) throw Error(`浮沉：${s.sink.id} 上一段已經斷了，不能再帶`); const S = open(s), at = (/** @type {string} */ id) => S.C.findIndex((/** @type {any} */ c) => c.id === id);
    for (const [id, v] of Object.entries(w.water)) { const c = S.C[at(id)]; c.Vw = Math.min(c.cap, /** @type {number} */ (v)); c.Va0 = c.cap - c.Vw; } for (const id of w.open) S.C[at(id)].sealed = 0;
    for (const [id, x, y, z, A, k] of w.holes) { S.C[at(id)].holed = 1; kind(s.sink).addHole(S, at(id), x, y, z, A, k); } for (const [i, A, f] of w.walls) { S.L[i].A = A; S.L[i].f = f; } for (const [i, d] of w.keel) S.dmg[i] = d;
    S.pw = w.power; S.hitN = { ...w.places }; w.turrets.forEach((/** @type {number} */ n, /** @type {number} */ i) => { S.MG[i].n = n; }); balance(s, null, null); S.cfV = w.pumped;
  }
  /** 段與段之間只跑浮沉。`sinkOf(單位)` → { sink, tuned }。給核心的 `carryIn({ settle })` @param {(ship: any) => { sink: any, tuned?: any }} sinkOf */
  const settle = sinkOf => (/** @type {any} */ ship, /** @type {number} */ sec, /** @type {'finish' | 'none'} */ counterFlood) => {
    if (!ship.flood) return {}; const { sink, tuned } = sinkOf(ship), s = create(sink, tuned, { from: ship.flood }); s.S.o.cf = counterFlood === 'finish' ? 1 : 0; let last = kind(sink).floodT(s.S);
    for (let n = 1; n <= sec * HZ && s.dyingAt < 0; n++) { step(s, 1e4); if (n % 400 === 0) { const w = kind(sink).floodT(s.S); if (Math.abs(w - last) < kind(sink).D.mass * 1e-5) break; last = w; } }   // 二十秒內水不再動，後面就一樣了
    const p = pose(s); return { flood: wounds(s), heel: p.heel, ...(p.state === 'dying' && { life: 'gone', rest: null }) };
  };

  // ── 往後預跑 ──
  /** 複製一份往後跑，看會不會沉、怎麼沉。`left`＝還剩幾小步；整包是純資料的部分用 `saveAhead` 存 @param {Flood} s @param {Depth} depth @param {number} [sec] */
  const ahead = (s, depth, sec = 240) => ({ s: copy(s), depth, left: Math.round(sec * HZ), ran: 0, facts: { sinksIn: s.dyingAt >= 0 ? 0 : -1, heelDeg: 0, trimDeg: 0, maxHeelDeg: 0, capsizeIn: -1, side: '', magazine: '', magazineIn: -1, breakIn: -1 } });
  /** 再跑幾小步，跑完回 true @param {ReturnType<typeof ahead>} a @param {number} [steps] */
  function advance(a, steps = 20) {
    const P = kind(a.s.sink), f = a.facts, look = (/** @type {boolean} */ first) => { const b = a.s.S && P.main(a.s.S); if (!b) return; f.maxHeelDeg = Math.max(f.maxHeelDeg, Math.abs(P.roll(b))); if (first) { f.heelDeg = P.roll(b); f.trimDeg = -P.trim(b); } };
    if (!a.ran && f.sinksIn === 0) look(true);
    for (let i = 0; i < steps && a.left > 0; i++) {
      a.left -= 1; a.ran += 1; step(a.s, a.depth); const t = a.ran * DT; if (f.sinksIn < 0) { const dying = a.s.dyingAt >= 0; if (dying) f.sinksIn = t; look(dying); }
      for (const n of a.s.news) { if (n.kind === 'capsize' && f.capsizeIn < 0) { f.capsizeIn = t; f.side = n.side; } else if (n.kind === 'cookoff' && f.magazineIn < 0) { f.magazineIn = t; f.magazine = n.magazine; } else if (n.kind === 'break' && f.breakIn < 0) f.breakIn = t; } a.s.news.length = 0;
      if (!a.s.S || a.s.rest || a.s.under) a.left = 0;
    }
    return a.left === 0;
  }
  /** @param {ReturnType<typeof ahead>} a */ const saveAhead = a => ({ ...structuredClone({ depth: a.depth, left: a.left, ran: a.ran, facts: a.facts }), s: save(a.s) });
  /** @param {any} j @param {any} sink @returns {ReturnType<typeof ahead>} */ const restoreAhead = (j, sink) => ({ ...structuredClone({ depth: j.depth, left: j.left, ran: j.ran, facts: j.facts }), s: restore(j.s, sink) });

  /** 船首、舯、船尾的水深 @param {Flood} s @param {{ depth: (x: number, z: number) => number }} world @param {readonly number[]} pos @param {number} hdg @returns {[number, number, number]} */
  const seabed = (s, world, pos, hdg) => { const h = kind(s.sink).D.half * .9, x = Math.sin(hdg) * h, z = -Math.cos(hdg) * h; return [world.depth(pos[0] + x, pos[2] + z), world.depth(pos[0], pos[2]), world.depth(pos[0] - x, pos[2] - z)]; };

  return { hz: HZ, create, hole, fire, strike, due, step, pose, save, restore, copy, drift, wounds, settle, ahead, advance, saveAhead, restoreAhead, seabed, kind };
}
