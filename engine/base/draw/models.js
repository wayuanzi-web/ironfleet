// 模型：先有方塊，再有遠層，再換平常層，近處再一段一段換近景。哪一層先到就先用哪一層，沒到的在背景慢慢來。
import { BoxGeometry, Matrix4, MeshStandardMaterial } from 'three';
import { makeReader } from './gltf.js';
import { withCuts } from './cuts.js';
import { closed } from '../load/fetch.js';
/** @typedef {import('./gltf.js').Level} Level */
/** @typedef {import('./textures.js').FileRow} FileRow */
/** @typedef {import('./textures.js').Pair} Pair */
/** @typedef {import('../../public.d.ts').ModelTier} ModelTier */
/** 一個模型的清單，模型管線產生。`flags.vertexPaint`＝頂點色真的是漆色；沒寫的話，頂點色是髒污與磨損的遮罩，不可以直接當顏色 @typedef {{ id: string, flags?: { vertexPaint?: boolean }, layers: { far: FileRow | null, near: FileRow | null, close?: FileRow[], wreck?: FileRow | null, seat?: FileRow | null }, tex: { half: Record<string, FileRow>, full: Record<string, FileRow> } }} Row */
/**
 * 代號 → 清單。`size` 是 [寬, 高, 長] 公尺，方塊替身用；`points` 是遠層沒帶的接點
 * @typedef {{ row: (id: string) => Row | null | undefined | Promise<Row | null | undefined>, size?: (id: string) => readonly number[] | undefined, points?: (id: string) => Record<string, readonly [number, number, number]> | undefined }} Catalog
 */
/** 一層的檔讀好以後 @typedef {{ name: string, file: string, levels: Level[], free: () => void }} Pack */
/** @typedef {{ id: string, row: Row | null, box: Level, levels: Level[], close: { z0: number, z1: number, level: Level | null }[], wreck: Level[], seat: Level[], packs: Map<string, Pack>, wants: Map<string, number>, points: Map<string, any>, handle: import('../../public.d.ts').ModelHandle, dead: boolean, stop: AbortSignal, rev: number, closeUp: Set<number> }} Model */

const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap'];
const layerName = (/** @type {string} */ n) => (n.startsWith('close') ? 'close' : n);

/**
 * @param {{ catalog: Catalog, get: (file: string, rank: number, signal?: AbortSignal) => Promise<ArrayBuffer>, textures: ReturnType<typeof import('./textures.js').makeTextures>, ledger: import('../../public.d.ts').MemoryLedger,
 *   background: ReturnType<typeof import('../load/plan.js').makeBackground>, before: (file: string) => boolean, rank: (id: string, layer: string, file: string) => number, fullTex: () => boolean,
 *   dress: (material: any, id: string) => void, shape?: (levels: Level[], id: string, name: string) => Promise<void>, finish: (levels: Level[], signal: AbortSignal) => Promise<void>, gone: (level: Level) => void, note?: (what: string, detail: unknown) => void }} p
 */
export function makeModels(p) {
  /** @type {Map<string, Model>} */
  const all = new Map(), note = p.note || (() => {});
  let era = 0; /** 中斷那一刻手上有哪幾層 @type {Map<Model, string[]>} */ const held = new Map();
  const cube = new BoxGeometry(1, 1, 1), grey = new MeshStandardMaterial({ color: 0x767c80, roughness: 0.9 });
  p.dress(grey, '');
  const read = makeReader({
    /** @param {string} name @param {any} look @param {any} ctx */
    async take(name, look, ctx) {
      const tex = /** @type {Row} */ (ctx.m.row).tex, pair = { half: tex.half?.[name] || null, full: tex.full?.[name] || null };
      const t = await p.textures.take(pair, look, ctx.rank, ctx.signal); ctx.took.push(t); return t;
    },
  });

  /** @param {string} id @returns {Level} */
  function boxOf(id) {
    const s = p.catalog.size?.(id) || [8, 6, 20];
    const local = new Matrix4().makeScale(s[0], s[1], s[2]).setPosition(0, s[1] / 2, 0);
    return { name: 'BOX', movers: [], pieces: [{ geometry: cube, material: grey, mover: -1, local, spots: null }], points: new Map(), hold: new Map(), radius: Math.hypot(...s) / 2, tris: 12, z0: null, z1: null };
  }

  /** 讀一層：下載 → 解開 → 貼圖 → 編好著色器、傳上顯示卡，全部好了才換上去 @param {Model} m @param {string} name @param {FileRow} row @param {number} rank @param {AbortSignal} signal */
  async function bring(m, name, row, rank, signal) {
    if (m.packs.has(name)) return;
    const my = era;
    const buf = await p.get(row.file, rank, signal), ctx = { m, rank, signal, took: /** @type {any[]} */ ([]) };
    /** @type {Level[]} */ let levels = [];
    const mats = new Set(), geos = new Set(), users = new Set(); let unbook = () => {};
    const free = () => { for (const l of levels) p.gone(l); for (const t of users) p.textures.leave(t); for (const t of ctx.took) p.textures.drop(t); for (const g of geos) g.dispose(); for (const x of mats) x.dispose(); unbook(); };
    try {
      levels = await read(buf, ctx); await p.shape?.(withCuts(levels), m.id, name);
      for (const l of withCuts(levels)) for (const q of l.pieces) { geos.add(q.geometry); mats.add(q.material); }
      if (m.dead || signal.aborted) throw closed();
      const sheets = new Set();
      for (const x of mats) { if (x.vertexColors && !m.row?.flags?.vertexPaint) x.vertexColors = false; p.dress(x, m.id); for (const k of MAPS) if (x[k]) { const s = p.textures.use(x[k]); if (s) { users.add(x[k]); sheets.add(s); } } }
      const bufs = new Set(); let bytes = 0;
      for (const g of geos) for (const a of [g.index, ...Object.values(g.attributes)]) if (a) bufs.add(a.isInterleavedBufferAttribute ? a.data : a);
      // 傳上去以後手上這一份就丟掉
      for (const b of bufs) { bytes += b.array.byteLength; b.onUpload(drop); }
      unbook = p.ledger.add('mesh', bytes, row.file);
      for (const s of sheets) await p.textures.warm(s);
      await p.finish(levels, signal);
      if (m.dead || signal.aborted) throw closed();
    } catch (e) { free(); throw e; }
    // 讀到一半圖形環境斷過：傳上去的那一半已經沒了，從頭再來
    if (my !== era) { free(); return bring(m, name, row, rank, signal); }
    m.packs.set(name, { name, file: row.file, levels, free });
    if (name.startsWith('close')) { const s = m.close[+name.slice(5)]; s.level = levels[0]; }
    else if (name === 'wreck') m.wreck = levels; else if (name === 'seat') m.seat = levels;
    else m.levels = [...m.levels, ...levels].sort((a, b) => b.tris - a.tris);
    // 接點：平常層的最準，蓋過去；其他層只補沒有的
    for (const l of levels) for (const [k, v] of l.points) if (name === 'near' || !m.points.has(k)) m.points.set(k, v);
    m.rev++;
    if (p.fullTex()) grade(m);
  }
  /** 這一層收回去 @param {Model} m @param {string} name @param {boolean} [keep] 等一下就拿回來，背景那邊的帳不動 */
  function lose(m, name, keep = false) {
    const k = m.packs.get(name); if (!k) return 0;
    const t = p.ledger.total;
    m.packs.delete(name); m.levels = m.levels.filter(l => !k.levels.includes(l)); if (name === 'wreck') m.wreck = []; if (name === 'seat') m.seat = [];
    if (name.startsWith('close')) m.close[+name.slice(5)].level = null;
    m.rev++; k.free(); if (!keep) p.background.drop(`${m.id}:${name}`);
    return t - p.ledger.total;
  }
  /** 原尺寸的貼圖：平常層有人要的才抓 @param {Model} m */
  function grade(m) {
    if (!m.row || !m.packs.has('near')) return;
    for (const x of new Set(withCuts(m.levels).flatMap(l => l.pieces.map(q => q.material)))) for (const k of MAPS) {
      const s = x[k] && p.textures.use(x[k]), full = s?.pair.full; if (!s || !full || s.tier === 'full') continue;
      p.background.want(`tex:${s.key}`, full.bytes, () => p.rank(m.id, 'tex', full.file), async sig => { await p.textures.swap(s, 'full', 5, sig); });
    }
  }
  /** @param {Model} m @param {string} name @returns {FileRow | null | undefined} */
  const rowOf = (m, name) => (name.startsWith('close') ? m.row?.layers.close?.[+name.slice(5)] : /** @type {any} */ (m.row?.layers)?.[name]);
  /** 對一次「有人要」和「手上有」，差的排進背景 @param {Model} m */
  function match(m) {
    if (!m.row || m.dead) return;
    const names = ['near', 'wreck', 'seat'].filter(n => m.wants.get(n) || (n === 'near' && m.wants.get('close')));
    if (m.wants.get('close')) for (const k of m.closeUp) names.push(`close${k}`);
    for (const n of names) {
      const row = rowOf(m, n); if (!row || m.packs.has(n)) continue;
      p.background.want(`${m.id}:${n}`, row.bytes, () => p.rank(m.id, layerName(n), row.file), sig => bring(m, n, row, 2, sig));
    }
  }
  /** 掛在 `makeStore` 的「model」這一種 @param {string} id @param {AbortSignal} signal */
  function open(id, signal) {
    const points = new Map();
    /** @type {Model} */
    const m = { id, row: null, box: boxOf(id), levels: [], close: [], wreck: [], seat: [], packs: new Map(), wants: new Map(), points, dead: false, stop: signal, rev: 0, closeUp: new Set(),
      handle: { id, points, get tier() { return m.packs.has('near') ? (m.close.some(c => c.level) ? 'close' : 'near') : m.levels.length ? 'far' : 'box'; } } };
    all.set(id, m);
    const value = (async () => {
      const row = await p.catalog.row(id); if (!row) throw Error(`清單裡沒有「${id}」這個模型`);
      m.row = row; m.close = (row.layers.close || []).map(c => ({ z0: c.z0 ?? -Infinity, z1: c.z1 ?? Infinity, level: null }));
      for (const [k, v] of Object.entries(p.catalog.points?.(id) || {})) points.set(k, v);
      // 遠層一定先到；開打前清單點名的層（自己那一台）也等它
      const first = row.layers.far ? 'far' : 'near', list = [first, ...['near', 'seat', ...m.close.map((_, i) => `close${i}`)].filter(n => n !== first && rowOf(m, n) && p.before(/** @type {FileRow} */ (rowOf(m, n)).file))];
      for (const n of list) { const r = rowOf(m, n); if (!r) throw Error(`模型「${id}」沒有可以畫的層`); await bring(m, n, r, 0, signal); }
      match(m); return m.handle;
    })();
    return {
      value,
      /** @param {ModelTier} tier */
      want(tier) { m.wants.set(tier, (m.wants.get(tier) || 0) + 1); match(m); return () => { m.wants.set(tier, (m.wants.get(tier) || 1) - 1); }; },
      free() { m.dead = true; if (all.get(id) === m) all.delete(id); for (const n of ['near', 'wreck', 'seat', ...m.close.map((_, i) => `close${i}`)]) p.background.drop(`${id}:${n}`); for (const k of [...m.packs.keys()]) lose(m, k); },
    };
  }
  return {
    all, open, lose, match, grade,
    /** 記憶體不夠用的近景放掉：沒有正在用的先 @param {(m: Model, name: string) => boolean} pick */
    shed(pick) { let n = 0; for (const m of all.values()) for (const k of [...m.packs.keys()]) if (pick(m, k)) n += lose(m, k); return n; },
    /** 圖形環境斷了：趁還沒恢復先全部收掉（這時候收，顯示卡那邊不會出錯），記住有哪幾層 */
    strip() { era++; for (const m of all.values()) { if (!held.has(m) && m.packs.size) held.set(m, [...m.packs.keys()]); for (const k of [...m.packs.keys()]) lose(m, k, true); } cube.dispose(); },
    /** 圖形環境回來以後：照順序把每一層重讀一次。讀的是瀏覽器快取，這裡不留第二份 @param {readonly string[]} first 先救誰 @param {() => Promise<void>} [then] 這幾個好了以後先做什麼（地面與海） */
    async restore(first, then) {
      const place = (/** @type {Model} */ m) => (first.indexOf(m.id) + 1 || 99), list = [...held].sort((a, b) => place(a[0]) - place(b[0])); held.clear();
      let asked = false;
      for (const [i, [m, was]] of list.entries()) {
        if (!asked && place(m) === 99) { asked = true; await then?.(); }
        for (const k of was) { const r = rowOf(m, k); if (r && !m.dead) await bring(m, k, r, i, m.stop).catch(e => { note('restore', e); if (!m.levels.length && !m.dead) throw e; }); }
      }
      if (!asked) await then?.();
    },
    dispose() { cube.dispose(); grey.dispose(); },
  };
}
/** @this {any} */
function drop() { this.array = null; }
