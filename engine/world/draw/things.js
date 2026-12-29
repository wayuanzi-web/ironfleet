// 場景裡的東西：建物、樹、樁。大小與位置和模擬的碰撞同一份；分成一塊一塊，照遠近換粗細，同一種粗細一次畫完。
// 這裡畫的是「還沒有專屬模型」時的樣子；有模型的那幾種，用 `skip` 交給別人畫。
import * as THREE from 'three';
import { AIR, CLOUD, END } from './glsl.js';

/** 一塊幾公尺；樹用到最細、中等、遠的，各到多遠【預設】 */
const CELL = 128, OUT = [130, 480, 2200];
/** 固定畫質檔的樹退多近（倍數）【預設】 */
const PLANTS = /** @type {Record<string, number>} */ ({ low: .5, standard: .75 });
/** 矮於這裡的細長東西當樁：只有一截幹 */
const STUMP = 3;
/** 炸掉的剩幾成高；和模擬的 `RUBBLE` 同一個數 */
const RUBBLE = .25;
/** 牆與屋頂的顏色（場景線性）【預設】 */
const WALL = /** @type {Record<string, number[]>} */ ({ wood: [.20, .15, .10], steel: [.20, .21, .20], concrete: [.32, .31, .28], soil: [.13, .10, .06] }), PLAIN = [.24, .22, .18];

/** 一個形狀：`K`＝哪一種料：0 牆或幹、1 屋頂、2 葉 */
const shape = (/** @type {number[]} */ P, /** @type {number[]} */ N, /** @type {number[]} */ K, /** @type {number[]} */ I) => ({ P: new Float32Array(P), N: new Float32Array(N), K: new Float32Array(K), I: new Uint16Array(I) });
/** 房子：半寬半深各 1；高 0 是地、1 是屋脊、2 是屋簷。整棟都在碰撞的方盒裡 */
function house() {
  const P = /** @type {number[]} */ ([]), N = /** @type {number[]} */ ([]), K = /** @type {number[]} */ ([]), I = /** @type {number[]} */ ([]);
  const face = (/** @type {number[]} */ n, /** @type {number} */ k, /** @type {number[][]} */ ...v) => { const o = K.length; for (const p of v) { P.push(...p); N.push(...n); K.push(k); } for (let i = 2; i < v.length; i++) I.push(o, o + i - 1, o + i); };
  face([1, 0, 0], 0, [1, 0, 1], [1, 0, -1], [1, 2, -1], [1, 2, 1]); face([-1, 0, 0], 0, [-1, 0, -1], [-1, 0, 1], [-1, 2, 1], [-1, 2, -1]);
  face([0, 0, 1], 0, [-1, 0, 1], [1, 0, 1], [1, 2, 1], [0, 1, 1], [-1, 2, 1]); face([0, 0, -1], 0, [1, 0, -1], [-1, 0, -1], [-1, 2, -1], [0, 1, -1], [1, 2, -1]);
  face([1, 0, 0], 1, [0, 1, 1], [1, 2, 1], [1, 2, -1], [0, 1, -1]); face([-1, 0, 0], 1, [0, 1, -1], [-1, 2, -1], [-1, 2, 1], [0, 1, 1]); return shape(P, N, K, I);
}
/** 樹：幹高 1、樹冠半徑 1，畫的時候各自乘上大小。`sides` 幹幾邊、`rings` 幾節、`leaves` 幾片葉、`cuts` 一片葉分幾節 @param {number} sides @param {number} rings @param {number} leaves @param {number} cuts @param {boolean} [flat] 葉子不折，最遠的用 */
function tree(sides, rings, leaves, cuts, flat = false) {
  const P = /** @type {number[]} */ ([]), N = /** @type {number[]} */ ([]), K = /** @type {number[]} */ ([]), I = /** @type {number[]} */ ([]), W = 2 * Math.PI;
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= sides; i++) { const a = i / sides * W; P.push(Math.cos(a), j / rings, Math.sin(a)); N.push(Math.cos(a), 0, Math.sin(a)); K.push(0); if (j && i) { const k = j * (sides + 1) + i, l = k - sides - 1; I.push(k, l, l - 1, k, l - 1, k - 1); } }
  for (let l = 0; l < leaves; l++) {
    // 一片葉：先往上、再垂下去，中間寬兩頭尖；兩邊往下折一點，從哪邊看都有厚薄
    const a = (l + .37 * (l % 3)) / leaves * W, up = [.55, .16, .34][l % 3], c = Math.cos(a), s = Math.sin(a), o = K.length, wide = leaves > 6 ? .17 : .30;
    for (let k = 0; k <= cuts; k++) {
      const t = k / cuts, r = t * (1 - .12 * t), y = up * t * 1.6 - (up + .75) * t * t, w = wide * Math.sin(Math.PI * Math.min(1, .12 + t * .86));
      for (const q of flat ? [-1, 1] : [-1, 0, 1]) { P.push(c * r - s * w * q, y - Math.abs(q) * w * .55, s * r + c * w * q); N.push(c * .25 - s * q * .5, 1, s * .25 + c * q * .5); K.push(2); }
      const m = flat ? 2 : 3; if (k) for (let q = 0; q < m - 1; q++) { const b = o + k * m + q; I.push(b - m, b - m + 1, b + 1, b - m, b + 1, b); }
    }
  }
  return shape(P, N, K, I);
}
/** 一個東西三組數。`aA`＝在哪、多高；`aB`＝房子：朝向的 sin、cos、半寬、半深；樹：自己的亂數、–、樹冠半徑、–；`aC`＝顏色、0 斜頂 1 平頂 2 炸掉了 */
const BODY = `attribute float aPart;attribute vec4 aA,aB,aC;
vec2 spin(vec2 p,vec2 r){return vec2(p.x*r.y-p.y*r.x,p.x*r.x+p.y*r.y);}
vec3 body(out vec3 n){vec3 q=position,w;float ruin=step(1.5,aC.w);
  #ifdef TREE
    float seed=aB.x,fat=max(.09,aA.w*.016),h;vec2 r=vec2(sin(seed*37.),cos(seed*37.));
    if(aPart<1.){float k=mix(1.6,.72,smoothstep(0.,.5,q.y));w=vec3(q.x*fat*k,q.y*(aA.w+.4)-.4,q.z*fat*k);n=normal;}else{w=q*aB.z;w.y+=aA.w-aB.z*.12;n=normalize(normal);w.xz+=sin(uT*1.3+seed*40.+q.xz*2.)*.05*aB.z*length(q.xz);}
    h=clamp(w.y/aA.w,0.,1.2);w.x+=.11*sin(seed*91.)*aA.w*h*h;w.y*=1.-.78*ruin;w.xz=spin(w.xz,r);n.xz=spin(n.xz,r);
  #else
    float tall=aA.w*mix(1.,${RUBBLE},ruin),drop=aC.w<.5?min(.30,.38*aB.z/max(aA.w,1.)):0.,y=q.y>1.5?1.-drop:q.y;w=vec3(q.x*aB.z,y>0.?y*tall:-2.,q.z*aB.w);n=aPart>.5?normalize(vec3(normal.x*drop*tall,aB.z,0.)):normal;w.xz=spin(w.xz,aB.xy);n.xz=spin(n.xz,aB.xy);
  #endif
  return w;}
`;

/**
 * @param {{ U: import('./glsl.js').Shared, eye: (c: THREE.Camera) => void, ground: import('../terrain.js').Ground, put: string, tier: string, skip?: (part: string) => boolean }} o `put`＝和地面同一個往鏡頭推深度的算式；`skip`＝這一種零件有專屬模型，別人畫
 */
export function makeThings({ U, eye, ground, put, tier, skip = () => false }) {
  const object = new THREE.Group(); object.name = 'things'; const mats = /** @type {THREE.Material[]} */ ([]);
  /** @param {any} defines @param {any} side */
  function paint(defines, side) {
    const m = new THREE.ShaderMaterial({
      lights: true, side, defines, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights]),
      vertexShader: `uniform vec3 uCam;uniform float uT;varying vec3 vP,vN,vC,vQ;varying float vPart;
        #include <common>
        #include <shadowmap_pars_vertex>
        ${put}${BODY}
        void main(){vec3 n,w=body(n);vPart=aPart;vQ=vec3(position.xz,w.y);vN=n;vC=aC.rgb*(aC.w>1.5?.35:1.);vP=vec3(aA.x-uCam.x,aA.y,aA.z-uCam.z)+w;vec4 worldPosition=vec4(vP.x+uCam.x,vP.y,vP.z+uCam.z,1.);vec3 transformedNormal=mat3(viewMatrix)*n;gl_Position=put(vP,1.);
          #include <shadowmap_vertex>
        }`,
      fragmentShader: `uniform sampler2D tRip;varying vec3 vP,vN,vC,vQ;varying float vPart;
        #include <common>
        #include <packing>
        #include <lights_pars_begin>
        #include <shadowmap_pars_fragment>
        #include <shadowmask_pars_fragment>
        ${AIR}${CLOUD}
        void main(){float d=length(vec3(vP.x,vP.y-uCam.y,vP.z)),sun;vec3 n=normalize(vN),c=vC;vec2 w=vP.xz+uCam.xz;
          #ifdef TREE
            n*=gl_FrontFacing?1.:-1.;float leaf=step(1.,vPart);c=mix(vec3(.17,.14,.105)*(.8+.3*step(.5,fract(vQ.z*2.2))),vC*(.62+.55*length(vQ.xy)),leaf);sun=max(dot(n,uSunL),0.)+leaf*max(dot(-n,uSunL),0.)*.55;
          #else
            // 牆上一條一條的板、屋頂的浪板，近看才有
            float k=1.-smoothstep(60.,420.,d),u=vPart>.5?dot(w,vec2(1.28,.96)):vQ.z*2.4,line=smoothstep(0.,.16,abs(fract(u)-.5));c*=mix(.93,.80+.24*line,k)*(vPart>.5?1.18:1.)*(.78+.5*texture2D(tRip,(w+vP.y*.7)/9.).a)*mix(.72,1.,smoothstep(0.,1.6,vQ.z));sun=max(dot(n,uSunL),0.);
          #endif
          c*=uSunC*sun*min(shade(vP),getShadowMask())+mix(uDn,uUp,.5+.5*n.y);gl_FragColor=vec4(mix(uFogC,c,airOf(uCam.y,vP.y,d)),1.);${END}}`,
    });
    Object.assign(m.uniforms, U); mats.push(m); return m;
  }
  const dark = (/** @type {any} */ defines) => { const m = new THREE.ShaderMaterial({ defines, side: THREE.DoubleSide, uniforms: { uT: U.uT }, vertexShader: `uniform float uT;${BODY}void main(){vec3 n,w=body(n);gl_Position=projectionMatrix*viewMatrix*vec4(aA.xyz+w,1.);}`, fragmentShader: '#include <packing>\nvoid main(){gl_FragColor=packDepthToRGBA(gl_FragCoord.z);}' }); mats.push(m); return m; };

  // —— 每一樣東西的三組數，先照塊排好；換粗細只是整段複製過去 ——
  /** @typedef {{ x: number, z: number, r: number, from: number, n: number, trees: boolean }} Lot */
  const lots = /** @type {Lot[]} */ ([]), sorted = /** @type {{ p: import('../terrain.js').Prop, trees: boolean, lot: string }[]} */ ([]);
  for (const p of ground.props) { const raw = ground.info.props[p.i]; if (skip(raw.part ?? '')) continue; const trees = raw.collide === 'line' && p.mat === 'wood'; sorted.push({ p, trees, lot: `${trees ? 1 : 0}|${Math.floor(p.x / CELL)}|${Math.floor(p.z / CELL)}` }); }
  sorted.sort((a, b) => a.lot < b.lot ? -1 : a.lot > b.lot ? 1 : a.p.i - b.p.i);
  const total = sorted.length, data = new Float32Array(total * 12), slot = new Map(); let trees = 0;
  sorted.forEach(({ p, trees: t, lot }, k) => {
    let l = lots[lots.length - 1]; if (!k || sorted[k - 1].lot !== lot) { const [, u, v] = lot.split('|').map(Number); lots.push(l = { x: (u + .5) * CELL, z: (v + .5) * CELL, r: CELL * .71, from: k, n: 0, trees: t }); } l.n++; l.r = Math.max(l.r, CELL * .71 + p.r); slot.set(p.i, k); if (t) trees++;
    const h = p.hi - p.lo, seed = (Math.imul(p.i + 1, 2654435761) >>> 0) / 4294967296, o = k * 12, vary = .82 + .36 * seed; data.set([p.x, p.lo, p.z, h], o);
    if (t) data.set([seed, 0, h < STUMP ? 0 : Math.min(4.6, 1.6 + h * .22) * (.85 + .3 * seed), 0, .055 * vary, .085 * vary, .026 * vary, 0], o + 4); else { const c = WALL[p.mat] ?? PLAIN; data.set([p.s, p.c, p.hw, p.hd, c[0] * vary, c[1] * vary, c[2] * vary, p.mat === 'concrete' || p.mat === 'soil' || h < 3 || h > 3 * Math.min(p.hw, p.hd) ? 1 : 0], o + 4); }
  });
  const kinds = /** @type {const} */ ([['house', house(), {}, THREE.FrontSide, total - trees], ['tree-near', tree(6, 5, 11, 4), { TREE: 1 }, THREE.DoubleSide, trees], ['tree-mid', tree(3, 1, 7, 2), { TREE: 1 }, THREE.DoubleSide, trees], ['tree-far', tree(2, 1, 4, 1, true), { TREE: 1 }, THREE.DoubleSide, trees]]);
  const leafy = paint({ TREE: 1 }, THREE.DoubleSide), hard = paint({}, THREE.FrontSide), leafyDark = dark({ TREE: 1 }), hardDark = dark({}); let bytes = data.byteLength;
  const groups = kinds.map(([name, s, , , most], i) => {
    const G = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedInterleavedBuffer(new Float32Array(most * 12), 12); a.setUsage(THREE.DynamicDrawUsage); ['aA', 'aB', 'aC'].forEach((k, j) => G.setAttribute(k, new THREE.InterleavedBufferAttribute(a, 4, j * 4)));
    G.setAttribute('position', new THREE.BufferAttribute(s.P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(s.N, 3)); G.setAttribute('aPart', new THREE.BufferAttribute(s.K, 1)); G.setIndex(new THREE.BufferAttribute(s.I, 1)); G.instanceCount = 0; bytes += a.array.byteLength * 2 + s.P.byteLength * 2;
    const m = new THREE.Mesh(G, i ? leafy : hard); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = -38.5; m.receiveShadow = true; m.castShadow = i < 2; m.customDepthMaterial = i ? leafyDark : hardDark; m.onBeforeRender = (_r, _s, c) => eye(c); if (most) object.add(m); return { m, G, a, n: 0, tris: s.I.length / 3, key: '' };
  });
  const give = { plants: 1, props: 1 }, base = PLANTS[tier] ?? 1, stat = { houses: 0, trees: [0, 0, 0], tris: 0, draws: 0 }; let ruins = 0, seen = NaN;
  /** 每一格：哪幾塊看得到、各用哪一種粗細。清單沒變就不重填 @param {THREE.Vector3} at @param {readonly (readonly number[])[]} planes @param {readonly any[]} props 核心的建物三態 @param {number} rev */
  function frame(at, planes, props, rev) {
    if (rev !== seen) { seen = rev; let now = 0; for (const p of props) { const k = slot.get(p.id); if (k === undefined) continue; const o = k * 12 + 11, gone = p.state === 'destroyed'; if (gone) now = Math.imul(now, 31) + p.id + 1 | 0; if (gone !== data[o] >= 1.5) data[o] += gone ? 2 : -2; } ruins = now; }
    const lists = /** @type {Lot[][]} */ ([[], [], [], []]);
    for (const l of lots) {
      const d = Math.max(0, Math.hypot(l.x - at.x, l.z - at.z) - l.r); let k = 0; if (l.trees) { const high = Math.max(0, at.y - 200), q = Math.hypot(d, high) / (give.plants * base); k = q < OUT[0] ? 1 : q < OUT[1] ? 2 : q < OUT[2] ? 3 : -1; } else if (d > 12000 * give.props) k = -1; if (k < 0) continue;
      let ok = true; for (const [a, b, c, e] of planes) if (a * l.x + b * (b > 0 ? ground.peak + 40 : -60) + c * l.z + e < -l.r * 1.1) { ok = false; break; } if (ok || k === 1 && d < 60 || !k && d < 200) lists[k].push(l);
    }
    stat.tris = stat.draws = 0;
    groups.forEach((g, i) => {
      const key = `${ruins}|${lists[i].map(l => l.from).join()}`;
      if (key !== g.key) { g.key = key; let n = 0; const out = /** @type {Float32Array} */ (g.a.array); for (const l of lists[i]) { out.set(data.subarray(l.from * 12, (l.from + l.n) * 12), n * 12); n += l.n; } g.n = n; g.G.instanceCount = n; g.m.visible = n > 0; g.a.clearUpdateRanges(); g.a.addUpdateRange(0, n * 12); g.a.needsUpdate = true; }
      if (g.n) { stat.draws++; stat.tris += g.n * g.tris; } if (i) stat.trees[i - 1] = g.n; else stat.houses = g.n;
    });
  }
  return { object, frame, stat, give, bytes: () => bytes, dispose() { for (const g of groups) g.G.dispose(); for (const m of mats) m.dispose(); } };
}
