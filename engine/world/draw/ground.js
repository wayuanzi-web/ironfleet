// 地面：全部格子共用一片網格，每一格多高、什麼顏色從圖裡讀，一圈一次畫完，最多四次。彈坑是重算碰到的那幾格，圖的張數不變，所以打再多記憶體也不會長。
import * as THREE from 'three';
import { liveGround } from '../terrain.js';
import { AIR, CLOUD, END, WAVES } from './glsl.js';
import { CELLS, ease, lookOf, morphOf, newEye, pick, reach, relief, ringOf, RINGS, TILE_TRIS } from './rings.js';
import { makeBaker, makeSlots, TEXELS, VERTS } from './tiles.js';
/** @typedef {import('./rings.js').Tile} Tile */
/** @typedef {import('./rings.js').Eye} Eye */

/** 顯示卡上最多放幾格；一格畫面最多重算幾格（一格約半毫秒到幾毫秒）【預設】 */
const SLOTS = 512, BAKES = 4;
/** 水面下這麼深就不畫：海面不透明，看不到。鏡頭在水裡時全畫 */
const SUNK = 4;

/** 一格的網格：33×33 個頂點，四邊往下折一圈。第三個數是 1 的是裙邊的底 */
function patch() {
  const n = VERTS, P = /** @type {number[]} */ ([]), I = /** @type {number[]} */ ([]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) P.push(i, j, 0);
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) { const a = j * n + i; I.push(a, a + n + 1, a + 1, a, a + n, a + n + 1); }
  const side = (/** @type {(i: number) => number[]} */ f, /** @type {boolean} */ turn) => { const o = P.length / 3; for (let i = 0; i < n; i++) { const [x, y] = f(i); P.push(x, y, 0, x, y, 1); } for (let i = 0; i < CELLS; i++) { const a = o + i * 2, q = turn ? [a, a + 1, a + 3, a, a + 3, a + 2] : [a, a + 3, a + 1, a, a + 2, a + 3]; I.push(...q); } };
  side(i => [i, 0], false); side(i => [i, CELLS], true); side(i => [0, i], true); side(i => [CELLS, i], false); return { P: new Float32Array(P), I: new Uint16Array(I) };
}
/** 地面、建物、碎浪共用：著色器裡的一段 */
export const PUT = `
// 深度往鏡頭推一點點，畫面位置不變：遠處的低地才不會和海面搶。露出水面的往前，水面下的往後
vec4 put(vec3 p,float push){vec4 e=viewMatrix*vec4(p.x+uCam.x,p.y,p.z+uCam.z,1.);e.xyz=mat3(viewMatrix)*vec3(p.x,p.y-uCam.y,p.z);vec4 c=projectionMatrix*vec4(e.xyz,1.);float d=max(length(e.xyz),1.),near=projectionMatrix[3][2]/(projectionMatrix[2][2]-1.),back=min(d*d*4.8e-7/max(near,.01),d*.03)*push;
  vec4 b=projectionMatrix*vec4(e.xyz*(1.-back/d),1.);if(c.w>0.&&b.w>0.)c.z=b.z/b.w*c.w;return c;}
`;
/** 頂點往下一層的樣子慢慢變：偶數的頂點不動，奇數的移到兩邊的中間，換層時就看不出來，邊也對得齊 */
const SHAPE = `precision highp sampler2DArray;
attribute vec4 aTile;attribute vec2 aMorph;uniform sampler2DArray tHigh;uniform vec2 uO,uHalf;varying vec3 vP;varying vec3 vUv;varying float vH;
float high(ivec2 q){return texelFetch(tHigh,ivec3(q,int(aTile.w+.5)),0).r;}
vec3 place(){ivec2 q=ivec2(position.xy+.5),o=q&1;vec2 p=clamp(aTile.xy+position.xy*aTile.z,uHalf.xx-uO,uHalf.yy-uO)+uO-uCam.xz;float h=high(q);
  float far=length(vec3(p,max(0.,uCam.y-3000.-h))),k=smoothstep(aMorph.x,aMorph.y,far);if(k>0.&&(o.x+o.y)>0)h=mix(h,.5*(high(q-o)+high(q+o)),k);
  vUv=vec3((.5+2.*position.xy)/${TEXELS}.,aTile.w);vH=h;return vec3(p.x,h,p.y);}
${PUT}`;
const LIT = `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
`;

/**
 * @param {{ U: import('./glsl.js').Shared, eye: (c: THREE.Camera) => void, ground: import('../terrain.js').Ground, tide: number, rings: import('./rings.js').Rings, tier: string }} o `rings`＝上限檔的 `view.sceneRings`
 */
export function makeEarth({ U, eye, ground, tide, rings, tier }) {
  // 會變的那一半和模擬叫同一支；`live` 由外面交進來，這裡只讀
  const live = /** @type {any} */ ({ marks: [], props: [], wrecks: [], rev: 0 }), earth = liveGround(ground, live, 0), shape = relief(ground), half = shape.half;
  const bake = makeBaker({ ground, height: earth.height, half, marks: () => live.marks }), slots = makeSlots(SLOTS);
  const own = { tHigh: { value: /** @type {any} */ (null) }, tSkin: { value: /** @type {any} */ (null) }, tTint: { value: /** @type {any} */ (null) }, uO: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(-half, half) }, uTide: { value: tide } };
  const stack = (/** @type {number} */ n, /** @type {any} */ data, /** @type {any} */ format, /** @type {any} */ type, /** @type {any} */ filter) => { const t = new THREE.DataArrayTexture(data, n, n, SLOTS); t.format = format; t.type = type; t.minFilter = t.magFilter = filter; t.generateMipmaps = false; t.unpackAlignment = 4; t.needsUpdate = true; t.onUpdate = () => { /** @type {any} */ (t.image).data = null; }; return t; };
  function textures() {
    for (const k of /** @type {const} */ (['tHigh', 'tSkin', 'tTint'])) own[k].value?.dispose();
    own.tHigh.value = stack(VERTS, new Float32Array(VERTS * VERTS * SLOTS), THREE.RedFormat, THREE.FloatType, THREE.NearestFilter); for (const k of /** @type {const} */ (['tSkin', 'tTint'])) own[k].value = stack(TEXELS, new Uint8Array(TEXELS * TEXELS * 4 * SLOTS), THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
  }
  textures();
  const material = (/** @type {boolean} */ fine) => { const m = new THREE.ShaderMaterial({
    lights: true, defines: fine ? { FINE: 1 } : {}, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights]),
    vertexShader: `uniform vec3 uCam;uniform float uTide;
      #include <common>
      #include <shadowmap_pars_vertex>
      ${SHAPE}
      void main(){vec3 p=place();p.y-=position.z*aTile.z*2.;vP=p;vec4 worldPosition=vec4(p.x+uCam.x,p.y,p.z+uCam.z,1.);vec3 transformedNormal=mat3(viewMatrix)*vec3(0.,1.,0.);gl_Position=put(p,clamp((vH-uTide)*4.,-1.,1.));
        #include <shadowmap_vertex>
      }`,
    fragmentShader: `precision highp sampler2DArray;uniform sampler2DArray tSkin,tTint;uniform sampler2D tRip;uniform float uTide;varying vec3 vP,vUv;varying float vH;
      ${LIT}${AIR}${CLOUD}
      void main(){vec3 V=vec3(vP.x,vP.y-uCam.y,vP.z);float d=length(V);vec4 skin=texture(tSkin,vUv),tint=texture(tTint,vUv);vec2 w=vP.xz+uCam.xz,g=skin.xy*2.-1.;float rough=tint.a,green=skin.a;vec3 c=tint.rgb*tint.rgb;
        // 大塊的深淺、樹冠或草叢、沙石的粒，一層一層，太遠看不清楚的淡掉
        vec4 big=texture2D(tRip,w/611.),mid=texture2D(tRip,w.yx/83.),leaf=texture2D(tRip,w/29.);float k1=1.-smoothstep(900.,3800.,d),k2=1.-smoothstep(240.,1300.,d);
        float tone=.80+.42*big.a+.30*(mid.a-.4)*mix(.35,1.,k1)*(.4+.6*rough);tone*=1.+green*(leaf.a*1.5-.62)*k2;g+=(mid.xy*2.-1.)*.16*rough*k1+(leaf.xy*2.-1.)*(.16+.62*green)*rough*k2;c=mix(c,c*vec3(1.28,1.10,.62),green*smoothstep(.35,.75,big.a)*.55);
        #ifdef FINE
          float k3=1.-smoothstep(60.,320.,d),k4=1.-smoothstep(14.,90.,d);vec4 clod=texture2D(tRip,w/7.3),bit=texture2D(tRip,w.yx/1.55);tone*=1.+(clod.a-.42)*.62*(.25+.75*rough)*k3+(bit.a-.42)*.60*(.3+.7*rough)*k4;g+=(clod.xy*2.-1.)*.42*rough*k3+(bit.xy*2.-1.)*.40*(.2+.8*rough)*k4;
        #endif
        vec3 n=normalize(vec3(g.x,sqrt(max(1.-dot(skin.xy*2.-1.,skin.xy*2.-1.),.04)),g.y));c*=tone;
        // 水邊的沙是濕的；水面下的越深越暗
        float wet=1.-smoothstep(.1,.75,vH-uTide+.25*(big.a-.5));c*=mix(1.,.52,wet);
        float hollow=clamp(1.-(.5-skin.z)*1.7,.35,1.12),sun=max(dot(n,uSunL),0.)*min(shade(vP),getShadowMask());
        vec3 light=uSunC*sun+mix(uDn,uUp,.5+.5*n.y)*hollow;vec3 o=c*light;
        // 濕沙反一點天光
        vec3 E=-V/max(d,1e-3);float f=1.-max(dot(n,E),0.);o+=uUp*wet*.22*f*f*f*step(uTide-.3,vH);
        gl_FragColor=vec4(mix(uFogC,o,airOf(uCam.y,vP.y,d)),1.);${END}}`,
  }); Object.assign(m.uniforms, U, own); return m; };
  const near = material(true), rest = material(false), { P, I } = patch(), object = new THREE.Group(); object.name = 'ground';
  const position = new THREE.BufferAttribute(P, 3), index = new THREE.BufferAttribute(I, 1);
  /** 一次繪製：最多 `most` 格 @param {any} mat @param {number} most @param {string} name */
  function batch(mat, most, name) {
    const G = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); G.setAttribute('position', position); G.setIndex(index); G.setAttribute('aTile', a); G.setAttribute('aMorph', b); G.instanceCount = 0;
    const m = new THREE.Mesh(G, mat); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; object.add(m); let n = 0;
    return { mesh: m, G, begin() { n = 0; }, get n() { return n; }, /** @param {number} x @param {number} z @param {number} step @param {number} layer @param {readonly number[]} mo */ add(x, z, step, layer, mo) { if (n >= most) return; a.setXYZW(n, x, z, step, layer); b.setXY(n, mo[0], mo[1]); n++; }, end() { G.instanceCount = n; m.visible = n > 0; for (const t of [a, b]) { t.clearUpdateRanges(); t.addUpdateRange(0, n * t.itemSize); t.needsUpdate = true; } } };
  }
  const O = own.uO.value, mats = [near, rest, rest, rest], batches = RINGS.map((r, i) => batch(mats[i], SLOTS, `ground-${r}`));

  // —— 碎浪帶：近圈與中圈裡，有水邊的那幾格再畫一次，浮在水面上 ——
  const surf = new THREE.ShaderMaterial({
    uniforms: { ...U, ...own }, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `uniform vec3 uCam;uniform float uTide,uT;
      #include <common>
      ${SHAPE}${WAVES}
      varying float vD,vWave;
      void main(){vec3 p=place();float y=uTide+waves(p.xz,vec4(1.)).x*shoal(p.xz).x;vWave=y-uTide;vD=y-p.y;p.y=max(y,p.y+.05);vP=p;gl_Position=position.z>.5?vec4(2.,2.,2.,1.):put(p,1.5);}`,
    fragmentShader: `uniform sampler2D tRip;varying vec3 vP,vUv;varying float vH,vD,vWave;uniform vec4 uSea;${AIR}${CLOUD}
      void main(){float d=length(vec3(vP.x,vP.y-uCam.y,vP.z));vec2 w=vP.xz+uCam.xz;float size=clamp(uSea.x,.12,2.),broad=texture2D(tRip,w/190.).a,lace=texture2D(tRip,w/11.+uT*vec2(.006,-.004)).a,fine=texture2D(tRip,w.yx/3.1-uT*vec2(.011,.007)).a;
        // 一道一道往岸上走：等深的地方連成一線，走到越淺越散
        float deep=1.1+1.3*size,saw=fract(vD*1.15/(.55+.45*size)+uT*.13+broad*1.7),line=smoothstep(.0,.05,saw)*exp(-saw*4.2),body=smoothstep(.02,.30,vD)*(1.-smoothstep(.45*deep,deep,vD)),tear=smoothstep(.30,.62,.55*lace+.45*fine+.35*line);
        float foam=body*(line*1.25*tear+.30*smoothstep(.52,.75,.6*lace+.4*fine)*(1.-smoothstep(.2,.9,vD)));
        // 沖上沙灘的那一片薄水，前緣一條白
        float up=(.10+.16*size)*(1.+.9*sin(uT*.62+broad*9.)),edge=vD+up,sheet=smoothstep(0.,.03,edge)*(1.-smoothstep(.0,.35,vD));foam+=sheet*(.20+.75*exp(-edge*14.))*smoothstep(.22,.5,.5*lace+.5*fine+.25);
        float a=clamp(foam,0.,1.)*.92*(1.-smoothstep(550.,980.,d));if(a<.012)discard;vec3 c=vec3(.62)*(uSunC*max(uSunL.y,0.)*shade(vP)+uUp);gl_FragColor=vec4(mix(uFogC,c,airOf(uCam.y,vP.y,d)),a);${END}}`,
  });
  const beach = batch(surf, 160, 'surf');

  // —— 算好的格子排隊上傳：真的要畫的那一刻才拿得到顯示卡 ——
  /** @type {{ layer: number, high: Float32Array, skin: Uint8Array, tint: Uint8Array }[]} */ let queue = []; const spare = /** @type {typeof queue} */ ([]);
  /** @param {THREE.WebGLRenderer} r */
  function flush(r) {
    if (!queue.length) return; const gl = /** @type {WebGL2RenderingContext} */ (r.getContext()), T = gl.TEXTURE_2D_ARRAY;
    for (const [t, k, n, f, y] of /** @type {const} */ ([[own.tHigh.value, 'high', VERTS, gl.RED, gl.FLOAT], [own.tSkin.value, 'skin', TEXELS, gl.RGBA, gl.UNSIGNED_BYTE], [own.tTint.value, 'tint', TEXELS, gl.RGBA, gl.UNSIGNED_BYTE]])) {
      r.initTexture(t); r.state.bindTexture(T, /** @type {any} */ (r).properties.get(t).__webglTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      for (const q of queue) gl.texSubImage3D(T, 0, 0, 0, q.layer, n, n, 1, f, y, q[k]); r.state.unbindTexture();
    }
    if (spare.length < BAKES * 2) spare.push(...queue.slice(0, BAKES * 2 - spare.length)); queue = [];
  }
  /** @param {import('./tiles.js').Slot} s */
  function fill(s) { const q = spare.pop() ?? { layer: 0, high: new Float32Array(VERTS * VERTS), skin: new Uint8Array(TEXELS * TEXELS * 4), tint: new Uint8Array(TEXELS * TEXELS * 4) }; q.layer = s.layer; [s.lo, s.hi] = bake(s.tile, q.high, q.skin, q.tint); s.dirty = false; queue.push(q); stat.baked++; }

  object.children.forEach((m, i) => { m.renderOrder = i < 4 ? -39 : -38; /** @type {any} */ (m).receiveShadow = i < 4; m.onBeforeRender = (r, _s, c) => { eye(c); O.set(origin.x, origin.z); flush(/** @type {any} */ (r)); }; });
  const eyes = /** @type {WeakMap<THREE.Camera, Eye>} */ (new WeakMap()), origin = { x: 0, z: 0 }, tiles = /** @type {Tile[]} */ ([]), asks = /** @type {import('./rings.js').Ask[]} */ ([]), M = new THREE.Matrix4(), F = new THREE.Frustum(), at = new THREE.Vector3();
  const give = { near: 1, finest: true }, stat = { look: /** @type {import('./rings.js').Look} */ ('ground'), tiles: [0, 0, 0, 0], tris: 0, draws: 0, baked: 0, waiting: 0, slots: 0, up: 0 };
  /** 彈坑多了、少了、換了：只重算碰到的 @type {Map<number, any>} */ let known = new Map(); let seenRev = NaN;
  function changed() {
    const now = new Map(live.marks.map((/** @type {any} */ m) => [m.id, m])), same = (/** @type {any} */ a, /** @type {any} */ b) => a && b && a.at[0] === b.at[0] && a.at[2] === b.at[2] && a.radiusM === b.radiusM && a.depthM === b.depthM;
    for (const [id, m] of known) if (!same(m, now.get(id))) slots.touch(m.at[0], m.at[2], m.radiusM * 2); for (const [id, m] of now) if (!same(known.get(id), m)) slots.touch(m.at[0], m.at[2], m.radiusM * 2);
    known = new Map([...now].map(([id, m]) => [id, { ...m, at: [...m.at] }]));
  }
  const pitted = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ size) => { for (const m of known.values()) if (m.at[0] + m.radiusM > x && m.at[0] - m.radiusM < x + size && m.at[2] + m.radiusM > z && m.at[2] - m.radiusM < z + size) return true; return false; };

  /** 這個鏡頭要畫哪些格子。每個鏡頭各記各的，小窗不會打亂主畫面 @param {number} t @param {THREE.Camera} camera @param {any} [world] 核心手上會變的那一份 @param {number} [rev] 版本號 @param {boolean} [full] 這一格就把看得到的全部算齊（載入頁、換鏡頭以前用） */
  function frame(t, camera, world, rev, full = false) {
    if (world) { live.marks = world.marks ?? []; live.props = world.props ?? []; } live.rev = rev ?? world?.rev ?? live.rev; const mark = `${live.rev}|${live.marks.length}`; if (/** @type {any} */ (mark) !== seenRev) { seenRev = /** @type {any} */ (mark); changed(); }
    let e = eyes.get(camera); const first = full || !slots.used; if (!e) eyes.set(camera, e = newEye());
    at.setFromMatrixPosition(camera.matrixWorld); const up = at.y - Math.max(tide, earth.height(at.x, at.z)); e.look = lookOf(rings, up, e.look); const R = ease(e, reach(rings, tier, e.look, give), t);
    F.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const planes = F.planes.map(p => [p.normal.x, p.normal.y, p.normal.z, p.constant]);
    const c = { x: at.x, y: at.y, z: at.z, planes, sink: at.y < tide + .5 ? -Infinity : tide - SUNK }, w = { relief: shape, back: rings.back, ready: slots.ready, pitted };
    let left = first ? Infinity : BAKES;
    for (const s of slots.dirty()) { if (left-- <= 0) break; fill(s); }
    // 第一次看：看得到的先一次算齊，不讓玩家看到粗的；之後每一格只補幾塊，沒補到的先用粗的頂著
    for (let round = 0; ; round++) {
      slots.next(); pick(w, c, e, tiles, asks); let did = 0; for (const a of asks) { if (left <= 0 && a.tile.level < 9) break; if (first && !a.seen && a.tile.level < 9) continue; const s = slots.take(a.tile); if (!s) break; fill(s); left--; did++; }
      if (!did) break; if (!first && !asks.some(a => a.tile.level === 9)) { pick(w, c, e, tiles, asks); break; }
    }
    origin.x = at.x; origin.z = at.z; for (const b of batches) b.begin(); beach.begin(); const mo = R.map((_, k) => morphOf(R, k));
    for (const q of tiles) { const s = /** @type {import('./tiles.js').Slot} */ (slots.all.get(q.key)), r = ringOf(q.level), x = q.x - at.x, z = q.z - at.z; batches[r].add(x, z, q.step, s.layer, mo[q.level]); if (r < 2 && s.lo < tide + 1.2 && s.hi > tide - 3) beach.add(x, z, q.step, s.layer, mo[q.level]); }
    for (const b of batches) b.end(); beach.end();
    stat.look = e.look; stat.up = up; stat.tiles = batches.map(b => b.n); stat.draws = batches.filter(b => b.n).length + (beach.n ? 1 : 0); stat.tris = (tiles.length + beach.n) * TILE_TRIS; stat.waiting = asks.length; stat.slots = slots.used; return planes;
  }
  return {
    object, frame, stat, live, height: earth.height, give, /** 這個鏡頭現在每一層用到多遠 */ reachOf: (/** @type {THREE.Camera} */ c) => eyes.get(c)?.reach ?? null,
    bytes: () => SLOTS * (VERTS * VERTS * 4 + TEXELS * TEXELS * 8) + P.byteLength + I.byteLength + (batches.length * SLOTS + 160) * 24 + shape.bytes,
    /** 圖形環境斷過：顯示卡上的都沒了，整疊重算 */ restore() { textures(); for (const m of [near, rest, surf]) Object.assign(m.uniforms, own); slots.clear(); queue = []; },
    dispose() { for (const b of [...batches, beach]) b.G.dispose(); for (const m of [near, rest, surf]) m.dispose(); for (const k of /** @type {const} */ (['tHigh', 'tSkin', 'tTint'])) own[k].value.dispose(); slots.clear(); queue = []; spare.length = 0; },
  };
}
