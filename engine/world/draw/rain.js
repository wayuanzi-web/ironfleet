// 雨絲：鏡頭在雨區裡才畫，一次繪製。雨滴在鏡頭四周 36 公尺的方塊裡循環落下，位置只看時間。
import * as THREE from 'three';
import { AIR, END } from './glsl.js';
import { dice } from '../num.js';

const BOX = 36, N = 1400;
/** @param {import('./glsl.js').Shared} U @param {(c: THREE.Camera) => void} eye */
export function makeRain(U, eye) {
  const roll = dice(5, 'rain'), P = new Float32Array(N * 6), E = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) P[i * 6 + k] = P[i * 6 + 3 + k] = roll() * BOX; E[i * 2 + 1] = .45 + .5 * roll(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('len', new THREE.BufferAttribute(E, 1));
  const own = { uWet: { value: 0 }, uFall: { value: new THREE.Vector3(0, -9, 0) }, uAt: { value: new THREE.Vector3() } };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...U, ...own },
    vertexShader: `attribute float len;uniform vec3 uFall,uAt;uniform float uT;varying float vA;void main(){vec3 p=mod(position+uFall*uT-uAt,${BOX}.)-${BOX / 2}.;p-=uFall/9.*len;float r=length(p);vA=(1.-smoothstep(10.,17.,r))*smoothstep(1.2,3.,r)*(len>0.?.2:1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float uWet;varying float vA;${AIR}void main(){gl_FragColor=vec4(uUp*.9+uSunC*.1,vA*uWet*.42);${END}}`,
  });
  const m = new THREE.LineSegments(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 50; m.name = 'rain';
  m.onBeforeRender = (_r, _s, c) => { eye(c); const p = U.uCam.value; m.matrixWorld.makeTranslation(p.x, p.y, p.z); own.uAt.value.set(p.x % BOX, p.y % BOX, p.z % BOX); };
  return { mesh: m, /** @param {number} wet 0–1 @param {{ x: number, z: number }} wind */ set(wet, wind) { m.visible = wet > .02; own.uWet.value = wet; own.uFall.value.set(wind.x * .8, -9, wind.z * .8); }, dispose() { g.dispose(); mat.dispose(); } };
}
