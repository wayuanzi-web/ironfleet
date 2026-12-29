// 島的簡單畫法：先有得看，引擎的地面分圈（工作 1-6h）做好就換掉。高度和查詢讀同一份；水面下畫到二十公尺深。建物畫成方盒。
import * as THREE from 'three';
import { AIR, CLOUD, END } from './glsl.js';

/** 地面種類的顏色（場景線性）；沒列的照土 */
const COLOR = /** @type {Record<string, number[]>} */ ({ seabed: [.30, .27, .19], reef: [.20, .22, .15], sand: [.46, .40, .28], 'coral-sand': [.52, .48, .37], grass: [.075, .105, .032], jungle: [.022, .042, .013], soil: [.13, .085, .05], mud: [.07, .055, .038], rock: [.15, .14, .125], road: [.20, .17, .13], concrete: [.30, .29, .27] });
const MAX = 420;

/** @param {import('./glsl.js').Shared} U @param {(c: THREE.Camera) => void} eye @param {import('../terrain.js').Ground} g */
export function makeLand(U, eye, g) {
  const mat = new THREE.ShaderMaterial({
    lights: true, vertexColors: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights]),
    vertexShader: `varying vec3 vP,vN,vC;
      #include <common>
      #include <shadowmap_pars_vertex>
      void main(){vec4 worldPosition=modelMatrix*vec4(position,1.);vec3 transformedNormal=normalMatrix*normal;vN=normal;vC=color;vP=worldPosition.xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <shadowmap_vertex>
      }`,
    fragmentShader: `uniform sampler2D tRip;varying vec3 vP,vN,vC;
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      ${AIR}${CLOUD}
      void main(){vec3 p=vec3(vP.x-uCam.x,vP.y,vP.z-uCam.z);float d=length(vec3(p.x,p.y-uCam.y,p.z));vec3 n=normalize(vN);
        float a=texture2D(tRip,vP.xz/37.).a,b=texture2D(tRip,vP.zx/411.).a,k=mix(.5,a,1.-smoothstep(200.,1500.,d));vec3 c=vC*(.62+.45*k+.35*b);
        float sun=max(dot(n,uSunL),0.)*min(shade(p),getShadowMask());c*=uSunC*sun+mix(uDn,uUp,.5+.5*n.y);gl_FragColor=vec4(mix(uFogC,c,airOf(uCam.y,vP.y,d)),1.);${END}}`,
  });
  Object.assign(mat.uniforms, U);
  const object = new THREE.Group(); object.name = 'land'; const parts = /** @type {THREE.BufferGeometry[]} */ ([]); let bytes = 0;
  const hook = (/** @type {THREE.Mesh} */ m) => { m.receiveShadow = true; m.renderOrder = -39; m.onBeforeRender = (_r, _s, c) => eye(c); object.add(m); parts.push(m.geometry); };
  g.blocks.forEach((b, k) => {
    // 裡面有更細的一塊就挖掉，只留兩格重疊
    const step = b.step * Math.max(1, Math.ceil((b.nx - 1) / MAX)), nx = Math.floor((b.x1 - b.x0) / step) + 1, ny = Math.floor((b.n1 - b.n0) / step) + 1, P = new Float32Array(nx * ny * 3), N = new Float32Array(nx * ny * 3), C = new Float32Array(nx * ny * 3), I = /** @type {number[]} */ ([]), fine = g.blocks.slice(0, k);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const o = (j * nx + i) * 3, x = b.x0 + i * step, z = -(b.n0 + j * step), h = g.bare(x, z), a = g.bare(x + step, z) - g.bare(x - step, z), c = g.bare(x, z + step) - g.bare(x, z - step), l = Math.hypot(a, 2 * step, c), R = g.info.radiusM, col = COLOR[h < 0 ? 'seabed' : Math.abs(x) < R && Math.abs(z) < R ? g.kind(x, z) : h < 3 ? 'sand' : g.info.outer?.cover ?? 'jungle'] ?? COLOR.soil;
      P[o] = x; P[o + 1] = h - (fine.length && fine.some(f => x > f.x0 && x < f.x1 && -z > f.n0 && -z < f.n1) ? step * .1 : 0); P[o + 2] = z; N[o] = -a / l; N[o + 1] = 2 * step / l; N[o + 2] = -c / l; C.set(col, o);
    }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const o = j * nx + i, x = b.x0 + i * step, n = b.n0 + j * step; if (fine.some(f => x > f.x0 + step && x + step < f.x1 - step && n > f.n0 + step && n + step < f.n1 - step)) continue;
      if (Math.max(P[o * 3 + 1], P[o * 3 + 4], P[(o + nx) * 3 + 1], P[(o + nx) * 3 + 4]) < -20) continue; I.push(o, o + 1, o + nx + 1, o, o + nx + 1, o + nx);
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('color', new THREE.BufferAttribute(C, 3)); G.setIndex(I); bytes += P.byteLength * 3 + I.length * 4; hook(new THREE.Mesh(G, mat));
  });
  // 建物：全部合成一個網格
  const P = /** @type {number[]} */ ([]), N = /** @type {number[]} */ ([]), C = /** @type {number[]} */ ([]);
  for (const p of g.props) {
    const cube = new THREE.BoxGeometry(p.hw * 2, p.hi - p.lo + 2, p.hd * 2).toNonIndexed().rotateY(-Math.atan2(p.s, p.c)).translate(p.x, (p.hi + p.lo) / 2 - 1, p.z), c = COLOR[p.mat] ?? [.24, .21, .17];
    P.push(.../** @type {any} */ (cube.attributes.position.array)); N.push(.../** @type {any} */ (cube.attributes.normal.array)); for (let i = 0; i < 36; i++) C.push(...c); cube.dispose();
  }
  if (P.length) { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); bytes += P.length * 12; const m = new THREE.Mesh(G, mat); m.castShadow = true; hook(m); }
  return { object, bytes: () => bytes, dispose() { for (const p of parts) p.dispose(); mat.dispose(); } };
}
