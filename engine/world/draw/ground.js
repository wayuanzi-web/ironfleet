// 地面：全部格子共用一片網格，每一格多高、什麼顏色從圖裡讀，一圈一次畫完，最多四次；碎浪另外兩次。彈坑是重算碰到的那幾格，圖的張數不變，所以打再多記憶體也不會長。
import * as THREE from 'three';
import { liveGround } from '../terrain.js';
import { AIR, CLOUD, END, WAVES } from './glsl.js';
import { CELLS, ease, lookOf, morphOf, newEye, pick, reach, relief, ringOf, RINGS } from './rings.js';
import { grain } from './noise.js';
import { makeBaker, makeSlots, TEXELS, VERTS } from './tiles.js';
/** @typedef {import('./rings.js').Tile} Tile */
/** @typedef {import('./rings.js').Eye} Eye */

/** 顯示卡上放幾格（每一種畫質；一格約 38 KB）；一格畫面最多重算幾格、花幾毫秒（至少一格）【預設】 */
const POOL = /** @type {Record<string, number>} */ ({ low: 224, standard: 288, fine: 352, auto: 400, unlimited: 576 }), BAKES = 4, BAKE_MS = 2.5;
/** 水面下這麼深就不畫：海面不透明，看不到。鏡頭在水裡時全畫 */
const SUNK = 4;

/** 一格的網格：33×33 個頂點，四邊往下折一圈。第三個數是 1 的是裙邊的底 */
function patch() {
  const n = VERTS, P = /** @type {number[]} */ ([]), I = /** @type {number[]} */ ([]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) P.push(i, j, 0);
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) { const a = j * n + i; I.push(a, a + n + 1, a + 1, a, a + n, a + n + 1); }
  const side = (/** @type {(i: number) => number[]} */ f, /** @type {boolean} */ turn) => { const o = P.length / 3; for (let i = 0; i < n; i++) { const [x, y] = f(i); P.push(x, y, 0, x, y, 1); } for (let i = 0; i < CELLS; i++) { const a = o + i * 2, q = turn ? [a, a + 1, a + 3, a, a + 3, a + 2] : [a, a + 3, a + 1, a, a + 2, a + 3]; I.push(...q); } };
  side(i => [i, 0], false); side(i => [i, CELLS], true); side(i => [0, i], true); side(i => [CELLS, i], false);
  // 碎浪用的：不要裙邊；遠一點的只取雙數的頂點（它們換層時不會動）
  const S = I.slice(0, CELLS * CELLS * 6), H = /** @type {number[]} */ ([]); for (let j = 0; j < CELLS; j += 2) for (let i = 0; i < CELLS; i += 2) { const a = j * n + i; H.push(a, a + 2 * n + 2, a + 2, a, a + 2 * n, a + 2 * n + 2); }
  return { S: new Uint16Array(S), H: new Uint16Array(H), P: new Float32Array(P), I: new Uint16Array(I) };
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
`;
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
  const SLOTS = POOL[tier] ?? POOL.auto;
  // 會變的那一半和模擬叫同一支；`live` 由外面交進來，這裡只讀
  const live = /** @type {any} */ ({ marks: [], props: [], wrecks: [], rev: 0 }), earth = liveGround(ground, live, 0), shape = relief(ground), half = shape.half;
  const bake = makeBaker({ ground, height: earth.height, half, marks: () => live.marks }), slots = makeSlots(SLOTS);
  const own = { tHigh: { value: /** @type {any} */ (null) }, tSkin: { value: /** @type {any} */ (null) }, tTint: { value: /** @type {any} */ (null) }, uO: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(-half, half) }, uTide: { value: tide }, tGrain: { value: grain() } };
  const stack = (/** @type {number} */ n, /** @type {any} */ data, /** @type {any} */ format, /** @type {any} */ type, /** @type {any} */ filter) => { const t = new THREE.DataArrayTexture(data, n, n, SLOTS); t.format = format; t.type = type; t.minFilter = t.magFilter = filter; t.generateMipmaps = false; t.unpackAlignment = 4; t.needsUpdate = true; t.onUpdate = () => { /** @type {any} */ (t.image).data = null; }; return t; };
  function textures() {
    own.tHigh.value = stack(VERTS, new Float32Array(VERTS * VERTS * SLOTS), THREE.RedFormat, THREE.FloatType, THREE.NearestFilter); for (const k of /** @type {const} */ (['tSkin', 'tTint'])) own[k].value = stack(TEXELS, new Uint8Array(TEXELS * TEXELS * 4 * SLOTS), THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
  }
  textures();
  const material = (/** @type {boolean} */ fine) => { const m = new THREE.ShaderMaterial({
    lights: true, defines: fine ? { FINE: 1 } : {}, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights]),
    vertexShader: `uniform vec3 uCam;uniform float uTide;
      #include <common>
      #include <shadowmap_pars_vertex>
      ${PUT}${SHAPE}
      void main(){vec3 p=place();p.y-=position.z*aTile.z*2.;vP=p;vec4 worldPosition=vec4(p.x+uCam.x,p.y,p.z+uCam.z,1.);vec3 transformedNormal=mat3(viewMatrix)*vec3(0.,1.,0.);gl_Position=put(p,clamp((vH-uTide)*4.,-1.,1.));
        #include <shadowmap_vertex>
      }`,
    fragmentShader: `precision highp sampler2DArray;uniform sampler2DArray tSkin,tTint;uniform sampler2D tGrain;uniform float uTide;varying vec3 vP,vUv;varying float vH;
      ${LIT}${AIR}${CLOUD}
      void main(){vec3 V=vec3(vP.x,vP.y-uCam.y,vP.z);float d=length(V);vec4 skin=texture(tSkin,vUv),tint=texture(tTint,vUv);vec2 w=vP.xz+uCam.xz,g=skin.xy*2.-1.;float rough=tint.a,green=skin.a;vec3 c=tint.rgb*tint.rgb;
        // 大塊的深淺、一叢一叢的草木、沙石的粒，一層比一層細；太遠看不清楚的淡掉，剩下平均
        vec4 big=texture2D(tGrain,w/900.),mid=texture2D(tGrain,w.yx/131.),leaf=texture2D(tGrain,w/31.);float k1=1.-smoothstep(1200.,5000.,d),k2=1.-smoothstep(260.,1500.,d);
        float lit_=.74+.52*big.a;lit_*=1.+(mid.a-.5)*.55*k1*(.35+.65*rough);lit_*=1.+(mix(leaf.a,leaf.b,green)-.5)*(.30+1.05*green*rough)*k2;g+=(mid.xy*2.-1.)*.12*rough*k1+(leaf.xy*2.-1.)*(.10+.34*green)*rough*k2;c=mix(c,c*vec3(1.30,1.06,.62),green*(1.-green*.6)*smoothstep(.40,.75,.6*big.a+.4*mid.a)*.7);
        #ifdef FINE
          float k3=1.-smoothstep(70.,420.,d),k4=1.-smoothstep(16.,110.,d),k5=1.-smoothstep(3.,22.,d);vec4 clod=texture2D(tGrain,w.yx/8.7),bit=texture2D(tGrain,w/2.3),dust=texture2D(tGrain,w.yx/.53);
          lit_*=1.+(mix(clod.a,clod.b,.5)-.5)*.80*(.30+.70*rough)*k3;lit_*=1.+(mix(bit.a,bit.b,.6)-.5)*.85*(.30+.70*rough)*k4;lit_*=1.+(dust.a-.5)*.7*k5;g+=(clod.xy*2.-1.)*.30*rough*k3+(bit.xy*2.-1.)*.34*(.2+.8*rough)*k4+(dust.xy*2.-1.)*.2*k5;
        #endif
        vec3 n=normalize(vec3(g.x,sqrt(max(1.-dot(skin.xy*2.-1.,skin.xy*2.-1.),.04)),g.y));c*=lit_;
        // 水邊的沙是濕的；水面下的越深越暗
        float wet=1.-smoothstep(.1,.75,vH-uTide+.25*(big.a-.5));c*=mix(1.,.52,wet);
        float hollow=clamp(1.-(.5-skin.z)*1.7,.35,1.12),sun=max(dot(n,uSunL),0.)*min(shade(vP),getShadowMask());
        vec3 light=uSunC*sun+mix(uDn,uUp,.5+.5*n.y)*hollow;vec3 o=c*light;
        // 濕沙反一點天光
        vec3 E=-V/max(d,1e-3);float f=1.-max(dot(n,E),0.);o+=uUp*wet*.22*f*f*f*step(uTide-.3,vH);
        gl_FragColor=vec4(mix(uFogC,o,airOf(uCam.y,vP.y,d)),1.);${END}}`,
  }); Object.assign(m.uniforms, U, own); return m; };
  const near = material(true), rest = material(false), { P, I, S, H } = patch(), object = new THREE.Group(); object.name = 'ground';
  const position = new THREE.BufferAttribute(P, 3), index = new THREE.BufferAttribute(I, 1);
  /** 一次繪製：最多 `most` 格 @param {any} mat @param {number} most @param {string} name @param {THREE.BufferAttribute} [idx] */
  function batch(mat, most, name, idx = index) {
    const G = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); G.setAttribute('position', position); G.setIndex(idx); G.setAttribute('aTile', a); G.setAttribute('aMorph', b); G.instanceCount = 0;
    const m = new THREE.Mesh(G, mat); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; object.add(m); let n = 0;
    return { mesh: m, G, tris: idx.count / 3, begin() { n = 0; }, get n() { return n; }, /** @param {number} x @param {number} z @param {number} step @param {number} layer @param {readonly number[]} mo */ add(x, z, step, layer, mo) { if (n >= most) return; a.setXYZW(n, x, z, step, layer); b.setXY(n, mo[0], mo[1]); n++; }, end() { G.instanceCount = n; m.visible = n > 0; for (const t of [a, b]) { t.clearUpdateRanges(); t.addUpdateRange(0, n * t.itemSize); t.needsUpdate = true; } } };
  }
  const O = own.uO.value, mats = [near, rest, rest, rest], batches = RINGS.map((r, i) => batch(mats[i], SLOTS, `ground-${r}`));

  // —— 碎浪帶：有水邊的那幾格再畫一次，浮在水面上 ——
  const surf = new THREE.ShaderMaterial({
    uniforms: { ...U, ...own }, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `uniform vec3 uCam;uniform float uTide,uT;
      #include <common>
      ${PUT}${SHAPE}${WAVES}
      varying float vD;
      void main(){vec3 p=place();float y=uTide+waves(p.xz,vec4(1.)).x*shoal(p.xz).x,d=length(p.xz);vD=y-p.y;p.y=max(y+.03+d*.0005,p.y+.04);vP=p;gl_Position=position.z>.5?vec4(2.,2.,2.,1.):put(p,1.6);}`,
    fragmentShader: `precision highp sampler2DArray;uniform sampler2DArray tSkin;uniform sampler2D tGrain;varying vec3 vP,vUv;varying float vH,vD;uniform vec4 uSea;${AIR}${CLOUD}
      void main(){if(vD<-.6||vD>5.)discard;float d=length(vec3(vP.x,vP.y-uCam.y,vP.z));vec2 w=vP.xz+uCam.xz;float size=clamp(uSea.x,.12,2.),broad=texture2D(tGrain,w/260.).a,lace=texture2D(tGrain,w/17.+uT*vec2(.004,-.003)).b,fine=texture2D(tGrain,w.yx/4.1-uT*vec2(.008,.006)).a;
        // 離水邊大約多遠＝深度 ÷ 坡度：平平一大片的淺灘不是岸，只有邊上那一圈有浪
        float slope=length(texture(tSkin,vUv).xy*2.-1.),shore=1.-smoothstep(16.,60.,max(vD,0.)/max(slope,.006)),lip=smoothstep(.05,.16,slope)*.8;
        // 一道一道往岸上走：等深的地方連成一線，走到越淺越散
        float deep=.7+1.2*size,saw=fract(vD*1.1/(.45+.45*size)+uT*.12+broad*2.3),line=smoothstep(0.,.06,saw)*exp(-saw*4.5),body=smoothstep(.02,.22,vD)*(1.-smoothstep(.4*deep,deep,vD)),tear=smoothstep(.34,.66,.5*lace+.35*fine+.30*line);
        float foam=body*max(shore,lip)*(line*1.35*tear+.35*smoothstep(.55,.78,.6*lace+.4*fine)*(1.-smoothstep(.2,.9,vD)));
        // 沖上沙灘的那一片薄水，前緣一條白
        float up=(.10+.16*size)*(1.+.9*sin(uT*.62+broad*9.)),edge=vD+up,sheet=smoothstep(0.,.03,edge)*(1.-smoothstep(0.,.35,vD))*shore;foam+=sheet*(.12+.75*exp(-edge*13.))*smoothstep(.25,.55,.5*lace+.5*fine+.12);
        // 遠了就看不出一道一道，剩下淡淡一條邊
        float far=smoothstep(500.,1600.,d);foam=mix(foam,.34*shore*(1.-smoothstep(.1,.9*deep,vD))*smoothstep(-.25,.02,vD),far);
        float a=clamp(foam,0.,1.)*.9*(1.-smoothstep(5000.,8000.,d));if(a<.012)discard;vec3 c=vec3(.62)*(uSunC*max(uSunL.y,0.)*shade(vP)+uUp);gl_FragColor=vec4(mix(uFogC,c,airOf(uCam.y,vP.y,d)),a);${END}}`,
  });
  const beach = [batch(surf, SLOTS, 'surf-near', new THREE.BufferAttribute(S, 1)), batch(surf, SLOTS, 'surf', new THREE.BufferAttribute(H, 1))];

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
  const give = { near: 1, finest: true }, stat = { look: /** @type {import('./rings.js').Look} */ ('ground'), tiles: [0, 0, 0, 0], tris: 0, draws: 0, baked: 0, waiting: 0, slots: 0, up: 0, /** 看得到的陸地最近多遠 */ near: Infinity };
  /** 彈坑多了、少了、換了：只重算碰到的 @type {Map<number, any>} */ let known = new Map(); let seenRev = NaN;
  function changed() {
    const now = new Map(live.marks.map((/** @type {any} */ m) => [m.id, m])), same = (/** @type {any} */ a, /** @type {any} */ b) => a && b && a.at[0] === b.at[0] && a.at[2] === b.at[2] && a.radiusM === b.radiusM && a.depthM === b.depthM;
    for (const [id, m] of known) if (!same(m, now.get(id))) slots.touch(m.at[0], m.at[2], m.radiusM * 2); for (const [id, m] of now) if (!same(known.get(id), m)) slots.touch(m.at[0], m.at[2], m.radiusM * 2);
    known = new Map([...now].map(([id, m]) => [id, { ...m, at: [...m.at] }]));
  }
  const pitted = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ size) => { for (const m of known.values()) if (m.at[0] + m.radiusM > x && m.at[0] - m.radiusM < x + size && m.at[2] + m.radiusM > z && m.at[2] - m.radiusM < z + size) return true; return false; };

  /** 這個鏡頭要畫哪些格子。每個鏡頭各記各的，小窗不會打亂主畫面 @param {number} t @param {THREE.Camera} camera @param {{ world?: any, worldRev?: number, full?: boolean, finest?: boolean }} now `world` `worldRev`＝核心手上會變的那一份與版本號；`full`＝這一格就把看得到的全部算齊 */
  function frame(t, camera, { world, worldRev: rev, full = false, finest = true }) {
    if (world) { live.marks = world.marks ?? []; live.props = world.props ?? []; } live.rev = rev ?? world?.rev ?? live.rev; const mark = `${live.rev}|${live.marks.length}`; if (/** @type {any} */ (mark) !== seenRev) { seenRev = /** @type {any} */ (mark); changed(); }
    let e = eyes.get(camera); const first = full || !slots.used; if (!e) eyes.set(camera, e = newEye());
    at.setFromMatrixPosition(camera.matrixWorld); const up = at.y - Math.max(tide, earth.height(at.x, at.z)); e.look = lookOf(rings, up, e.look); const R = ease(e, reach(rings, tier, e.look, { near: give.near, finest: give.finest && finest }), t);
    F.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const planes = F.planes.map(p => [p.normal.x, p.normal.y, p.normal.z, p.constant]);
    const c = { x: at.x, y: at.y, z: at.z, planes, sink: at.y < tide + .5 ? -Infinity : tide - SUNK }, w = { relief: shape, back: rings.back, ready: slots.ready, pitted };
    let left = first ? Infinity : BAKES; const t0 = performance.now(), spend = () => { left = !first && performance.now() - t0 > BAKE_MS ? 0 : left - 1; };
    for (const s of slots.dirty()) { if (left <= 0) break; fill(s); spend(); }
    // 第一次看：看得到的先一次算齊，不讓玩家看到粗的；之後每一格只補幾塊，沒補到的先用粗的頂著
    for (let round = 0; ; round++) {
      slots.next(); pick(w, c, e, tiles, asks); let did = 0; for (const a of asks) { if (left <= 0 && a.tile.level < 9) break; if (first && !a.seen && a.tile.level < 9) continue; const s = slots.take(a.tile, a.seen); if (!s) break; fill(s); spend(); did++; }
      if (!did) break; if (!first && !asks.some(a => a.tile.level === 9)) { pick(w, c, e, tiles, asks); break; }
    }
    origin.x = at.x; origin.z = at.z; for (const b of batches) b.begin(); for (const b of beach) b.begin(); stat.near = Infinity; const mo = R.map((_, k) => morphOf(R, k));
    for (const q of tiles) { const s = /** @type {import('./tiles.js').Slot} */ (slots.all.get(q.key)), r = ringOf(q.level), x = q.x - at.x, z = q.z - at.z; batches[r].add(x, z, q.step, s.layer, mo[q.level]); if (s.hi > tide) { const w = CELLS * q.step; stat.near = Math.min(stat.near, Math.hypot(Math.max(x, 0, -x - w), Math.max(z, 0, -z - w))); } if (r < 3 && s.lo < tide + .6 && s.hi > tide - 3) beach[r ? 1 : 0].add(x, z, q.step, s.layer, mo[q.level]); }
    for (const b of batches) b.end(); for (const b of beach) b.end();
    stat.look = e.look; stat.up = up; stat.tiles = batches.map(b => b.n); stat.draws = stat.tris = 0; for (const b of [...batches, ...beach]) if (b.n) { stat.draws++; stat.tris += b.n * b.tris; } stat.waiting = asks.length; stat.slots = slots.used; return planes;
  }
  return {
    object, frame, stat, live, height: earth.height, give, /** 這個鏡頭現在每一層用到多遠 */ reachOf: (/** @type {THREE.Camera} */ c) => eyes.get(c)?.reach ?? null,
    bytes: () => SLOTS * (VERTS * VERTS * 4 + TEXELS * TEXELS * 8) + P.byteLength + I.byteLength + (batches.length + 2) * SLOTS * 24 + shape.bytes + 256 * 256 * 4 * 4 / 3,
    /** 圖形環境斷過：顯示卡上的都沒了，整疊重算。舊的不用收，收一個已經不在的會報錯 */ restore() { textures(); for (const m of [near, rest, surf]) Object.assign(m.uniforms, own); slots.clear(); queue = []; },
    dispose() { for (const b of [...batches, ...beach]) b.G.dispose(); for (const m of [near, rest, surf]) m.dispose(); for (const k of /** @type {const} */ (['tHigh', 'tSkin', 'tTint'])) own[k].value.dispose(); own.tGrain.value.dispose(); slots.clear(); queue = []; spare.length = 0; },
  };
}
