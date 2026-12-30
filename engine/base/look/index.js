// 外觀：材質、玻璃、反射、甲板陰影、髒污、旗、天線、尾流、煙囪煙、受損。交給 `openBase({ look })` 就整套接上；不給，底座照樣畫得出來。
// 規則全寫在材質名稱上，這裡不認得任何一型。受損只讀快照，不寫回。
import { PCFSoftShadowMap, Vector3 } from 'three';
import { makeEnv } from './env.js';
import { makeFleet } from './fleet.js';
import { AO, makeSheet, shadeDeck } from './body.js';
import { coated, dress, makeLibrary } from './dress.js';
import { finishOf, BARREL, TYPES } from './materials.js';
import { makeMarks } from './marks.js';
import { makeNoise } from './noise.js';
import { useTone } from './curve.js';
import { makeShed, tied } from './shed.js';
import { linesOf, wirePiece } from './wires.js';
/** @typedef {import('../draw/gltf.js').Level} Level */
/** @typedef {import('./body.js').Body} Body */
/** 三檔各開到哪裡；執行時改 `look.level(n)`，不必重編著色器。2 全開、1 煙少一些、0 只留輪廓與整體明暗 */
export const TIER = /** @type {Record<string, number>} */ ({ low: 0, standard: 1, fine: 2, unlimited: 2, auto: 2 });

/**
 * @param {{
 *   body?: (id: string) => Body | null | undefined, lib?: (id: string) => any, notes?: (id: string) => import('./body.js').LookNotes | null | undefined,
 *   wind?: () => { x: number, y: number, z: number } | null, parts?: { wake?: boolean, smoke?: boolean }, curve?: boolean
 * }} [o] `body`＝代號 → `hull.json`；`lib`＝共用材質代號 → 配方加貼圖清單；`notes`＝這一型的外觀設定（蓋過 `hull.json` 的 `look`）；`wind`＝現在的風，公尺／秒；`parts`＝哪一樣改由別人畫
 */
export function makeLook(o = {}) {
  const noise = makeNoise(), marks = makeMarks(), shed = makeShed(), eye = new Vector3(), sun = new Vector3(), up = new Vector3(), dn = new Vector3(), dir = new Vector3(0, 1, 0);
  const shared = { tNoise: { value: noise }, tHurt: { value: marks.tex }, uQ: { value: 2 }, uTime: { value: 0 }, uWind: { value: new Vector3(-6, 0, 3.6) }, uShSpan: { value: 100 }, uBounce: { value: new Vector3() }, uNight: { value: 0 }, uPx: { value: .001 }, uLit: { value: 1 } };
  /** @type {Map<string, import('./body.js').Sheet>} */ const sheets = new Map(); /** @type {any} */ let base = null; /** @type {ReturnType<typeof makeEnv> | null} */ let env = null; /** @type {ReturnType<typeof makeFleet> | null} */ let fleet = null; /** @type {ReturnType<typeof makeLibrary> | null} */ let library = null; let off = () => {}; const odd = /** @type {Set<string>} */ (new Set()); const booked = /** @type {Map<string, () => void>} */ (new Map());
  /** @param {string} id @param {number} [radius] */
  function sheet(id, radius = 20) {
    let s = sheets.get(id); if (s) return s; const b = o.body?.(id) || null, notes = o.notes?.(id); sheets.set(id, s = makeSheet(notes ? { ...b, look: { ...b?.look, ...notes } } : b, radius)); return s;
  }
  const V = (/** @type {any} */ a, /** @type {Vector3} */ v) => (Array.isArray(a) ? v.fromArray(a) : a.isColor ? v.set(a.r, a.g, a.b) : v.copy(a));

  /** 一片材質穿上樣子。`openBase` 每讀進一片就叫一次 @param {any} m @param {string} id */
  const look = (m, id) => { if (m.userData?.flat || !library) return; const s = sheet(id); dress(m, { sheet: s, shared, library, metre: s.ship ? .25 : 1, tier: shared.uQ.value }); };
  const out = {
    /** 每一台要多帶兩組資料（位置、受損），實例那邊看到這個才會開 */ marked: true, shared, marks, shed, sheets,
    get fleet() { return fleet; }, get env() { return env; },
    /** 底座開好以後接上 @param {{ view: any, textures: any, ledger: any, tier: string, note: (what: string, detail: unknown) => void }} b */
    open(b) {
      base = b; shared.uQ.value = TIER[b.tier] ?? 2; if (o.curve !== false) useTone(b.view.renderer); b.view.renderer.shadowMap.type = PCFSoftShadowMap;
      library = makeLibrary({ lib: o.lib, textures: b.textures, full: () => b.view.quality.tex === 'full', note: b.note }); env = makeEnv({ renderer: b.view.renderer, scene: b.view.scene, ledger: b.ledger });
      fleet = makeFleet({ scene: b.view.scene, fog: b.view.fog, shared, ledger: b.ledger }); Object.assign(fleet.parts, o.parts); off = b.ledger.add('texture', 256 * 256 * 4 * 4 / 3 + marks.tex.image.data.byteLength, '外觀');
      // 先烘一張：環境圖從無到有會讓每一支著色器重編
      this.light({ sunDir: [.4, .8, .4], sunColor: [1, 1, 1], sunPower: .7, skyUp: [.4, .5, .6], skyDown: [.1, .1, .1], fog: { color: [.6, .7, .8] }, night: 0 });
    },
    /** 讀好一層、還沒登記材質以前：換上有清漆的材質、砲管分出來、天線長出來、量甲板陰影 @param {Level[]} levels @param {string} id @param {string} name */
    async shape(levels, id, name) {
      const s = sheet(id, levels[0]?.radius), done = new Map(), guns = new Map();
      for (const l of levels) {
        for (const p of l.pieces) {
          const m = p.material; if (p.geometry.attributes.color) m.userData.wear = true; const f = finishOf(m.name, m.userData.from, s.ship);
          if (!TYPES[m.name] && !odd.has(m.name)) { odd.add(m.name); base?.note('look-name', { why: `不認得的材質「${m.name}」（${id}），先當漆面` }); }
          if (f.coat && shared.uQ.value > 0 && !m.userData.flat) { if (!done.has(m)) done.set(m, coated(m, f.coat)); p.material = done.get(m); }
          else if (s.ship && m.name === 'paint' && p.mover >= 0 && BARREL.name.test(l.movers[p.mover].name)) { if (!guns.has(m)) { const g = m.clone(); g.userData.barrel = true; guns.set(m, g); } p.material = guns.get(m); }
        }
        if (l.wires) for (const g of tied(linesOf(l.wires), s.body?.drops)) { const w = wirePiece(g.lines, shared); if (w) l.pieces.push({ ...w, names: g.names }); }
      }
      if (name === 'near' && s.ship) await shadeDeck(levels[0], s, k => !['deck', 'canvas', 'wire', 'glass'].includes(levels[0].pieces[k].material.name));
      if (s.shaded && !booked.has(id) && base) booked.set(id, base.ledger.add('texture', AO.w * AO.h * 4, '甲板陰影')); // 每一型一張，留到底座關掉
    },
    /** 這一台現在的四個數字，實例那邊照抄 @param {number} id @param {any} u @param {number} now */
    mark(id, u, now) { const s = sheets.get(u.unit); return marks.of(id, u, s ? { body: s.body, box: s.box } : null, now); },
    /** 這一台掉了、不用再畫的零件 @param {number} id @param {any} u */ off(id, u) { return shed.of(id, u, sheets.get(u.unit)?.body); },
    /** 世界換了 @param {any} w */ world(w) { fleet?.sea(w?.shared); },
    /** 光變了：反射、反彈光、白沫與煙的顏色跟著 @param {any} l `world.light` */
    light(l) {
      env?.light(l, performance.now() / 1000); V(l.sunDir, dir).normalize(); V(l.sunColor, sun).multiplyScalar(l.sunPower); V(l.skyUp, up); V(l.skyDown, dn); shared.uNight.value = l.night || 0;
      // 甲板把光反上來：平台底下才不會全黑
      const k = .105 * Math.PI, y = Math.max(0, dir.y); shared.uBounce.value.set((sun.x * y + up.x) * k * 1.06, (sun.y * y + up.y) * k, (sun.z * y + up.z) * k * .89); shared.uLit.value = Math.min(1, (sun.y * y + up.y) / .9); fleet?.light({ sunDir: dir, sun, up, dn });
    },
    /** 每一格、畫之前 @param {{ snap: any, poses: ReadonlyMap<number, any>, dt: number }} f @param {any} cam 主鏡頭 */
    frame(f, cam) {
      const t = f.snap.t, w = o.wind?.(); shared.uTime.value = t; if (w) shared.uWind.value.set(w.x, w.y, w.z); eye.copy(cam.position); shared.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, base.view.renderer.domElement.height); shared.uShSpan.value = base.view.shadowSpan;
      const list = []; for (const [id, p] of f.poses) { const s = sheets.get(p.unit); if (!s?.ship) continue; const u = f.snap.units.get(id); if (!u) continue; const d = p.pos.distanceToSquared(eye); if (d < 9e8) list.push({ id, unit: p.unit, pose: p, view: u, sheet: s, d, funnel: u.zones.funnel ? (u.zones.funnel.state === 'destroyed' ? 1 : 1 - u.zones.funnel.hpFrac) : 0 }); }
      list.sort((a, b) => a.d - b.d); fleet?.frame(list, eye, shared.uWind.value, t, shared.uQ.value);
    },
    /** 執行時換檔：0 省、1 標準、2 精緻 @param {number} n */ level(n) { shared.uQ.value = Math.max(0, Math.min(2, n)); },
    clear() { marks.clear(); shed.clear(); fleet?.clear(); },
    /** @param {boolean} on */ lost(on) { if (on) { env?.lost(); marks.lost(); fleet?.lost(); noise.needsUpdate = true; for (const s of sheets.values()) { s.uniforms.tAo.value.needsUpdate = true; if (s.uniforms.tDk.value) s.uniforms.tDk.value.needsUpdate = true; } } },
    close() { env?.close(); fleet?.close(); marks.close(); noise.dispose(); off(); for (const f of booked.values()) f(); booked.clear(); for (const s of sheets.values()) s.dispose(); sheets.clear(); library = null; },
  };
  // `fleet`、`env` 是現拿的（開好以後才有），所以照抄屬性本身，不抄當下的值
  return /** @type {typeof look & typeof out} */ (Object.defineProperties(look, Object.getOwnPropertyDescriptors(out)));
}
