// 斷開以後怎麼畫：同一個模型畫好幾份，每一份只露出自己那一截，切口咬成鋸齒；裡面是船艙，外面是翻出來的鋼板。沒斷的時候不用這裡，照底座原來的畫法。
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, Matrix4, Mesh, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, Vector2, Vector3 } from 'three';
import { makeHerd, NOCUT } from '../../base/draw/herd.js';
import { alive, sample } from '../../ship/flood/record.js';
import { only, readMerged, rowFor } from './merged.js';
import { pools, tears } from './rooms.js';
/** @typedef {import('../../base/draw/gltf.js').Level} Level */
/** @typedef {import('./rooms.js').Mesh} RoomMesh */
/** 主畫面的模型那一層 */ const LAYER = 3;
/** 切口兩邊的「外面」：−1e9、1e9 是平的切，兩倍的是要咬成鋸齒的船身斷口 */ const FLAT = 1e9, TORN = 2e9, /** 比 FLAT 再外面一點：第一段不可以是空的，不然那一堆畫法當成沒挖 */ EDGE = 1.2e9;
const NOISE = /* glsl */`
float skHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float skNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(skHash(i),skHash(i+vec2(1,0)),f.x),mix(skHash(i+vec2(0,1)),skHash(i+vec2(1,1)),f.x),f.y);}
float skEat(vec2 p,float s){return (skNoise(p/s*.55)*2.2+skNoise(p/s*2.1)*1.1-1.25)*s;}`;

/** 艙裡的材質：離斷口越深越暗；燈有電才亮 @param {any} fog */
export function makeInside(fog) {
  const make = () => {
    const u = { uSkCut: { value: new Vector2(-FLAT, FLAT) }, uSkSize: { value: 1 }, uSkLamp: { value: 1 }, uSkTorn: { value: 1 } }, m = new MeshStandardMaterial({ vertexColors: true, roughness: .86, metalness: .12, side: DoubleSide });
    m.name = 'sink-inside'; m.userData.u = u; m.onBeforeCompile = (/** @type {any} */ s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkP; varying float vSkL;').replace('#include <color_vertex>', 'vColor=vec4(color.rgb*color.rgb,1.);vSkL=color.a;vSkP=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSkP; varying float vSkL; uniform vec2 uSkCut; uniform float uSkSize,uSkLamp,uSkTorn;${NOISE}`)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat skD=min(vSkP.z-uSkCut.x,uSkCut.y-vSkP.z);if(uSkTorn>.5&&skD<max(-.2,skEat(vec2(vSkP.x*.9,floor(vSkP.y*.6)*3.1),uSkSize)*.7))discard;')
        .replace('#include <opaque_fragment>', 'float skIn=max(skD,0.);outgoingLight*=mix(1.,.72*mix(.10,1.,exp(-skIn/(8.*uSkSize+1.5)))*mix(.35,1.,smoothstep(0.,2.5*uSkSize,skIn)),uSkTorn);outgoingLight+=vec3(1.,.74,.4)*(vSkL*uSkLamp*2.2+uSkLamp*uSkTorn*.05*diffuseColor.rgb);\n#include <opaque_fragment>');
    }; m.customProgramCacheKey = () => 'sink-inside'; return fog.patch(m);
  };
  const water = fog.patch(new MeshStandardMaterial({ color: 0x0d1c20, roughness: .1, transparent: true, opacity: .84, side: DoubleSide, depthWrite: false })); water.name = 'sink-pool'; return { make, water };
}
/** 影子也只丟自己那一截的 */
function cutDepth() {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking }); m.onBeforeCompile = (/** @type {any} */ s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRow,aCut;varying vec4 vSkCut;varying float vSkZ;').replace('#include <project_vertex>', '#include <project_vertex>\nvSkCut=aCut;vSkZ=dot(aRow,vec4(position,1.));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSkCut;varying float vSkZ;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif((vSkZ>=vSkCut.x&&vSkZ<vSkCut.y)||(vSkZ>=vSkCut.z&&vSkZ<vSkCut.w))discard;');
  }; m.customProgramCacheKey = () => 'sink-shadow'; return m;
}
/** @param {RoomMesh} r */
function geometry(r) { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(r.pos, 3)); g.setAttribute('normal', new BufferAttribute(r.nor, 4, true)); g.setAttribute('color', new BufferAttribute(r.col, 4, true)); g.setIndex(new BufferAttribute(r.idx, 1)); return g; }
const weight = (/** @type {RoomMesh} */ r) => r.pos.byteLength + r.nor.byteLength + r.col.byteLength + r.idx.byteLength;
const REL = new Matrix4(), M = new Matrix4(), F16 = new Float32Array(16), EYE = new Vector3();

/** @param {{ base: any, marked: boolean, file?: (name: string) => Promise<ArrayBuffer>, note?: (what: string, why: string) => void }} o `base`＝`openBase()` 給的；`file`＝讀產物裡的一個檔，沒給就不用沉沒版 */
export function makeHulks({ base, marked, file, note = () => {} }) {
  const view = base.view, inside = makeInside(view.fog), depth = cutDepth(); /** @type {WeakMap<any, any>} */ const torn = new WeakMap(); const mine = /** @type {Set<any>} */ (new Set());
  /** 底座「會挖掉一段」的那一份，再多咬出鋸齒、燻黑邊緣 @param {number} size */
  const ragged = size => (/** @type {any} */ m) => {
    let t = torn.get(m); if (t) return t; const was = view.twin(m); t = was.clone(); mine.add(t); m.addEventListener('dispose', () => { t.dispose(); mine.delete(t); torn.delete(m); });
    t.onBeforeCompile = (/** @type {any} */ s, /** @type {any} */ r) => {
      was.onBeforeCompile.call(was, s, r); s.uniforms.uSkSize = { value: size }; const own = /attribute\s+vec4\s+aBodyX/.test(s.vertexShader);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSk;${marked && !own ? 'attribute vec4 aBodyX,aBodyY;' : ''}`).replace('#include <project_vertex>', `#include <project_vertex>\nvSk=vec3(${marked ? 'dot(aBodyX,vec4(position,1.)),dot(aBodyY,vec4(position,1.))' : 'position.xy'},step(.0001,dot(aRow.xyz,aRow.xyz)));`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSk;uniform float uSkSize;${NOISE}`)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat skA=vCut.x<-1.5e9?vFade.y-vCut.y:1e9,skB=vCut.w>1.5e9?vCut.z-vFade.y:1e9,skE=min(skA,skB);if(vSk.z<.5)skE=1e9;if(skE<9.*uSkSize){skE-=max(0.,skEat(vSk.xy,uSkSize));if(skE<0.)discard;}')
        .replace('#include <opaque_fragment>', 'outgoingLight*=mix(.1,1.,smoothstep(0.,4.5*uSkSize,skE));\n#include <opaque_fragment>');
    };
    t.customProgramCacheKey = () => `${was.customProgramCacheKey()}|torn${size}`; torn.set(m, t); return t;
  };

  /**
   * 一艘。`parts`＝那一刻各部位的角度，斷了以後就停在那裡
   * @param {{ shape: import('./shape.js').Shape, model: any, rooms: () => RoomMesh, seed?: number }} s
   */
  function open(s) {
    const root = new Group(), herd = makeHerd({ layer: LAYER, twin: ragged(Math.round(Math.max(.18, s.shape.size) * 20) / 20), marked }), k = s.shape.size, deep = 14 + 46 * k; root.matrixAutoUpdate = false; view.scene.add(herd.root, root);
    /** @type {Map<string, { src: Level, level: Level, made: any[] }>} */ const picks = new Map(); /** @type {Map<number, { mats: any[], group: Group, pool: Mesh, at: number, mat: any }>} */ const guts = new Map(); let rm = /** @type {RoomMesh | null} */ (null), shared = /** @type {any} */ (null), off = () => {}, bytes = 0;
    const book = () => { off(); off = base.ledger.add('mesh', bytes, '船艙'); };
    /** 一層裡只留這一段的零件：砲塔看它自己站在哪、掉了的不留 @param {string} key @param {Level} src @param {(p: any) => boolean} keep @param {(c: import('./merged.js').Chunk) => boolean} chunk 沉沒版烤好的那幾片，挑哪幾塊 */
    function pick(key, src, keep, chunk) { let p = picks.get(key); if (p && p.src === src) return p.level; if (p) toss(key, p); const made = /** @type {any[]} */ ([]), add = (/** @type {any} */ g) => made.push(g); p = { src, made, level: { ...src, pieces: src.pieces.flatMap((/** @type {any} */ q) => { if (!q.chunks) return keep(q) ? [q] : []; const c = only(q, chunk, add); return c ? [c] : []; }) } }; picks.set(key, p); return p.level; }
    const toss = (/** @type {string} */ key, /** @type {{ level: Level, made: any[] }} */ p) => { herd.forget(p.level); for (const g of p.made) g.dispose(); picks.delete(key); };
    /** @type {{ src: Level, of: string, got: Awaited<ReturnType<typeof readMerged>> | null, off: () => void } | null} */ let merged = null; let shut = false;
    /** 沉沒版：要用的那一份換了就重讀；回傳載好的那一層 @param {any} m @param {Record<string, number>} parts @returns {Level | null} */
    function slim(m, parts) {
      const src = m.levels[0]; if (!file || !src) return null; const row = rowFor(m); if (!row) return null; if (merged && merged.src === src && merged.of === row.of) return merged.got?.level ?? null; const old = merged, me = merged = { src, of: row.of, got: /** @type {any} */ (null), off: () => {} }; if (old) lose(old);
      void file(row.file).then(b => readMerged(b, m, row.of, { ...parts })).then(got => { if (shut || merged !== me) { got.free(); return; } me.got = got; me.off = base.ledger.add('mesh', got.bytes, '沉沒版'); }).catch(e => note('沉沒', `沉沒版讀不到，用一般模型：${e?.message ?? e}`)); return null;
    }
    const lose = (/** @type {any} */ x) => { if (!x.got) return; for (const [key, p] of picks) if (p.src === x.got.level) toss(key, p); x.off(); x.got.free(); };
    const rootOf = (/** @type {Level} */ l, /** @type {number} */ i) => { while (i >= 0 && l.movers[i].up >= 0) i = l.movers[i].up; return i; };
    function room() { if (rm) return rm; rm = s.rooms(); shared = geometry(rm); bytes += weight(rm); book(); return rm; }
    /** 這一段的船艙、斷口、艙裡的水 @param {any} b @param {number} id */
    function gut(b, id) {
      let g = guts.get(id); if (g) return g; const S = s.shape, group = new Group(), mats = [], ends = [b.z0 > S.z0 + .1, b.z1 < S.z1 - .1], add = (/** @type {BufferGeometry} */ geo, /** @type {any} */ mat) => { const m = new Mesh(geo, mat); m.layers.set(LAYER); m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; group.add(m); return m; }; group.matrixAutoUpdate = false;
      const body = inside.make(); body.userData.u.uSkCut.value.set(ends[0] ? b.z0 : -FLAT, ends[1] ? b.z1 : FLAT); body.userData.u.uSkSize.value = Math.max(.18, k); mats.push(body);
      if (ends[0] || ends[1]) {
        const r = room(), geo = new BufferGeometry(); for (const n in /** @type {any} */ (shared).attributes) geo.setAttribute(n, /** @type {any} */ (shared).attributes[n]); geo.setIndex(/** @type {any} */ (shared).index);
        const lo = ends[0] ? b.z0 - 1 : b.z1 - deep, hi = ends[1] ? b.z1 + 1 : b.z0 + deep, find = (/** @type {number} */ z) => { let a = 0, c = r.mid.length; while (a < c) { const m = (a + c) >> 1; if (r.mid[m] < z) a = m + 1; else c = m; } return a; }, i0 = find(lo), i1 = find(hi); geo.setDrawRange(i0 * 6, Math.max(0, i1 - i0) * 6); add(geo, body);
        const rag = inside.make(); rag.userData.u.uSkTorn.value = 0; rag.userData.u.uSkLamp.value = 0; mats.push(rag); for (const [on, z, d] of /** @type {[boolean, number, 1 | -1][]} */ ([[ends[0], b.z0, 1], [ends[1], b.z1, -1]])) if (on) { const t = tears(S, z, d, (s.seed ?? 1) + id); add(geometry(t), rag).castShadow = true; }
      }
      const pg = new BufferGeometry(); pg.setAttribute('position', new BufferAttribute(new Float32Array(9 * 260), 3).setUsage(DynamicDrawUsage)); pg.setAttribute('normal', new BufferAttribute(new Float32Array(9 * 260), 3).setUsage(DynamicDrawUsage)); pg.setDrawRange(0, 0); const pool = add(pg, inside.water); pool.renderOrder = 1; if (!ends[0] && !ends[1]) pool.visible = false;
      root.add(group); guts.set(id, g = { mats, group, pool, at: -99, mat: body }); return g;
    }
    return {
      root, herd,
      /** 著色器先編好，斷開那一格才不會頓 */
      async warm() { const l = s.model.levels[0]; if (!l) return; const list = herd.soften(l); await view.compile([...list]); },
      /**
       * 畫這一刻。回傳最大那一段的中心（世界座標），陰影與鏡頭用
       * @param {any} rec @param {number} t @param {Matrix4} world 錄製的世界 → 遊戲的世界 @param {Record<string, number>} parts @param {readonly number[]} [mark] @param {number} [power] 有沒有電 @param {ReadonlySet<string> | null} [off] 沉以前就掉了的零件，不畫
       */
      frame(rec, t, world, parts, mark, power = 0, off = null) {
        EYE.copy(view.cam.position); herd.root.position.copy(EYE); herd.root.updateMatrix(); root.position.copy(EYE); root.updateMatrix(); herd.begin(); for (const g of guts.values()) g.group.visible = false;
        const m = s.model, thin = slim(m, parts), near = thin ?? m.levels[0] ?? m.box, close = near === m.levels[0] ? m.close.filter((/** @type {any} */ c) => c.level) : [], gone = /** @type {string[]} */ ([]); for (let i = 0; i < rec.nb; i++) { const b = rec.bodies[i]; if (b?.kind === 'turret' && t >= b.t0) gone.push(b.name); } const goneKey = `${gone.join()}|${off ? [...off].join() : ''}`, lost = (/** @type {import('./merged.js').Chunk} */ c) => !!off && c.names.some(n => off.has(n));
        for (const [key, p] of picks) if (p.src !== near && !close.some((/** @type {any} */ c) => c.level === p.src)) toss(key, p);
        for (let id = 0; id < rec.nb; id++) {
          const b = rec.bodies[id]; if (!b || !alive(rec, id, t)) continue; sample(rec, id, t, F16); M.fromArray(F16).premultiply(world); REL.copy(M); const e = REL.elements; e[12] -= EYE.x; e[13] -= EYE.y; e[14] -= EYE.z;
          if (b.kind === 'turret') { const k0 = near.movers.findIndex((/** @type {any} */ q) => q.name === b.name); if (k0 >= 0) herd.put(pick(`t${b.name}|${goneKey}`, near, p => p.mover >= 0 && under(near, p.mover, k0), c => c.names.includes(b.name) && !lost(c)), REL, parts, 1, NOCUT, mark, off); continue; }
          const z0 = b.z0 > s.shape.z0 + .1 ? b.z0 : -FLAT, z1 = b.z1 < s.shape.z1 - .1 ? b.z1 : FLAT, keep = (/** @type {Level} */ l) => (/** @type {any} */ p) => { if (p.mover < 0) return true; const r = l.movers[rootOf(l, p.mover)]; if (gone.some(n => { const q = l.movers.findIndex(v => v.name === n); return q >= 0 && under(l, p.mover, q); })) return false; return r.z >= z0 && r.z < z1; };
          const slab = (/** @type {string} */ key, /** @type {Level} */ l, /** @type {number} */ a, /** @type {number} */ c) => herd.put(pick(`${id}|${key}|${goneKey}`, l, keep(l), c => !lost(c) && (c.z === null || (c.z >= z0 && c.z < z1 && !gone.some(n => c.names.includes(n))))), REL, parts, 1, a <= -FLAT && c >= FLAT ? NOCUT : [a === z0 && a > -FLAT ? -TORN : -EDGE, a, c, c === z1 && c < FLAT ? TORN : EDGE], mark, off);
          // 有近景的那幾截用近景，剩下的用平常層
          let left = /** @type {[number, number][]} */ ([[z0, z1]]); for (const [i, c] of close.entries()) { const a = Math.max(z0, c.z0), d = Math.min(z1, c.z1); if (d - a < .1) continue; slab(`c${i}`, c.level, a === -Infinity ? -FLAT : a, d === Infinity ? FLAT : d); left = left.flatMap(([p, q]) => /** @type {[number, number][]} */ ([[p, Math.min(q, a)], [Math.max(p, d), q]]).filter(([x, y]) => y - x > .1)); }
          left.forEach(([a, c], i) => slab(`n${i}`, near, a, c));
          if (z0 <= -FLAT && z1 >= FLAT) continue; const g = gut(b, id); g.group.visible = true; g.group.matrix.copy(REL); g.group.matrixWorldNeedsUpdate = true; for (const c of g.group.children) c.matrixWorldNeedsUpdate = true;
          g.mat.userData.u.uSkLamp.value = power > .5 || (t - b.t0 < 3.5 && Math.sin(t * 47) * Math.sin(t * 13) > .1) ? 1 : 0;
          const f = Math.min(rec.n - 1, Math.round(t / rec.dt)); if (rec.fl && Math.abs(f - g.at) >= Math.max(1, .2 / rec.dt)) { g.at = f; const pa = /** @type {any} */ (g.pool.geometry.attributes.position), na = /** @type {any} */ (g.pool.geometry.attributes.normal), n = pools(s.shape, rec, f, b, F16, pa.array); for (let i = 0; i < n; i++) na.setXYZ(i, F16[1], F16[5], F16[9]); pa.needsUpdate = na.needsUpdate = true; g.pool.geometry.setDrawRange(0, n); }
        }
        herd.end(); for (const c of /** @type {any[]} */ (herd.root.children)) if (!c.userData.sk) { c.userData.sk = 1; c.castShadow = true; if (c.geometry.attributes.aCut) c.customDepthMaterial = depth; }
      },
      /** 正在用沉沒版 */ get slim() { return !!merged?.got; }, get draws() { let n = herd.stat.draws; for (const g of guts.values()) if (g.group.visible) n += g.group.children.length; return n; }, get tris() { return herd.stat.tris; },
      hide() { herd.begin(); herd.end(); for (const g of guts.values()) g.group.visible = false; },
      close() { shut = true; for (const [key, p] of [...picks]) toss(key, p); if (merged) lose(merged); merged = null; herd.dispose(); root.removeFromParent(); for (const g of guts.values()) { for (const c of /** @type {any[]} */ (g.group.children)) { if (shared && c.geometry.index === shared.index) { for (const n of Object.keys(c.geometry.attributes)) c.geometry.deleteAttribute(n); c.geometry.setIndex(null); } c.geometry.dispose(); } for (const m of g.mats) m.dispose(); } guts.clear(); shared?.dispose(); off(); },
    };
  }
  /** `i` 是不是 `top` 自己或掛在它底下 */ const under = (/** @type {Level} */ l, /** @type {number} */ i, /** @type {number} */ top) => { for (; i >= 0; i = l.movers[i].up) if (i === top) return true; return false; };
  return { open, dispose() { inside.water.dispose(); depth.dispose(); for (const t of mine) t.dispose(); mine.clear(); } };
}
