// 天空：蓋滿畫面、放在最遠處，畫在海與地面之後、雲之前。地平線以下畫成遠海的顏色，飛得再高也不會看到海的邊。
import * as THREE from 'three';
import { AIR, END, SKY } from './glsl.js';

/** 蓋滿畫面的一個三角形 */
export function screen() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); return g; }
/** 由畫面位置算出看出去的方向；鏡頭的兩個矩陣由 `aim` 每一次畫之前設 */
export const RAY = 'uniform mat4 uInv,uWorld;varying vec2 vUv;varying vec3 vRay;void main(){vUv=position.xy*.5+.5;vec4 v=uInv*vec4(position.xy,1.,1.);vRay=mat3(uWorld)*(v.xyz/v.w);gl_Position=vec4(position.xy,1.,1.);}';
export const aim = (/** @type {any} */ u, /** @type {THREE.Camera} */ c) => { u.uInv.value.copy(c.projectionMatrixInverse); u.uWorld.value.copy(c.matrixWorld); };
export const rayUniforms = () => ({ uInv: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() } });

/** @param {import('./glsl.js').Shared} U @param {(c: THREE.Camera) => void} eye */
export function makeSky(U, eye) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, uniforms: { ...U, ...rayUniforms() }, vertexShader: RAY,
    fragmentShader: `varying vec2 vUv;varying vec3 vRay;${AIR}${SKY}
      void main(){vec3 d=normalize(vRay),c=skyOf(d,1.);
        if(d.y<0.){float t=max(uCam.y,1.)/max(-d.y,1e-4);c=mix(mix(uDeep*(uUp+uSunC*max(uSunL.y,0.)),uMid,.12),uFogC,1.-airOf(uCam.y,0.,t));}
        gl_FragColor=vec4(c+(ign(gl_FragCoord.xy)-.5)*(c*.012+.0002),1.);${END}}`,
  });
  mat.depthFunc = THREE.LessEqualDepth;
  const m = new THREE.Mesh(screen(), mat); m.frustumCulled = false; m.renderOrder = -30; m.name = 'sky';
  m.onBeforeRender = (_r, _s, c) => { eye(c); aim(mat.uniforms, c); }; return m;
}
