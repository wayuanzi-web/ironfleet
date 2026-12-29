// 映在金屬與玻璃上的天：拿現在的光做一個小小的天空，烘成一張環境圖。光變了夠多才重烘。
import { BackSide, Color, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { targetBytes } from '../ledger.js';
/** 差多少才重烘；兩次之間至少隔幾秒 */
const CHANGE = .06, REST = 1.5;
const vec = (/** @type {any} */ v, /** @type {Vector3} */ o) => (Array.isArray(v) ? o.fromArray(v) : v.isColor ? o.set(v.r, v.g, v.b) : o.copy(v));

/** @param {{ renderer: any, scene: any, ledger: import('../../public.d.ts').MemoryLedger }} o */
export function makeEnv({ renderer, scene, ledger }) {
  const U = { up: { value: new Vector3() }, dn: { value: new Vector3() }, hor: { value: new Vector3() }, sun: { value: new Vector3() }, dir: { value: new Vector3(0, 1, 0) } };
  const mat = new ShaderMaterial({ side: BackSide, depthWrite: false, toneMapped: false, uniforms: U, vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    // 天頂比平均的天光暗、地平線亮、海面暗；太陽旁邊一圈亮
    fragmentShader: `uniform vec3 up,dn,hor,sun,dir;varying vec3 v;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
      void main(){vec3 d=normalize(v);float u=clamp(d.y,0.,1.),q=1.-u;vec3 c=mix(up*vec3(.12,.18,.32),up*vec3(.36,.46,.58),q*q*q);c=mix(c,hor,exp(-u*7.));float s=max(dot(d,dir),0.);
      if(d.y>0.){vec2 p=d.xz/(d.y+.12)*2.2;float k=smoothstep(.42,.72,n(p)*.6+n(p*2.3+7.)*.3+n(p*5.1)*.1)*smoothstep(.02,.2,d.y);c=mix(c,hor*1.15,k*.8);c+=sun*(pow(s,36.)*.22+pow(s,6.)*.07);}
      c=mix(c,mix(hor*.5,dn*.9,smoothstep(0.,-.25,d.y)),smoothstep(.01,-.03,d.y));gl_FragColor=vec4(c,1.);}` });
  const ball = new Mesh(new SphereGeometry(10, 32, 24), mat), stage = new Scene(); stage.add(ball);
  /** @type {any} */ let pm = null; /** @type {any} */ let baked = null; let off = () => {}, at = -1e9, bakes = 0; const was = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], next = [...was], A = new Vector3(), C = new Color();
  function bake() {
    pm ||= new PMREMGenerator(renderer); const target = renderer.getRenderTarget(), old = baked; baked = pm.fromScene(stage, .01, .1, 100); renderer.setRenderTarget(target); scene.environment = baked.texture;
    if (old) old.dispose(); else off = ledger.add('target', targetBytes(baked.width, baked.height), '反射'); bakes++;
  }
  return {
    get texture() { return baked?.texture || null; }, get bakes() { return bakes; },
    /** @param {any} l `world.light` @param {number} now 秒 */
    light(l, now) {
      vec(l.skyUp, U.up.value); vec(l.skyDown, U.dn.value); vec(l.sunDir, U.dir.value).normalize(); vec(l.sunColor, U.sun.value).multiplyScalar(l.sunPower); if (l.hor) vec(l.hor, U.hor.value); else { C.setRGB(l.fog.color[0], l.fog.color[1], l.fog.color[2]); U.hor.value.set(C.r, C.g, C.b).multiplyScalar(1.6); }
      let i = 0; for (const u of [U.up, U.hor, U.sun, U.dir]) { A.copy(u.value); next[i++] = A.x; next[i++] = A.y; next[i++] = A.z; }
      let gap = 0, size = 1e-4; for (let k = 0; k < 9; k++) { gap = Math.max(gap, Math.abs(next[k] - was[k])); size = Math.max(size, next[k], was[k]); } for (let k = 9; k < 12; k++) gap = Math.max(gap, Math.abs(next[k] - was[k]) * size * .5);
      if (baked && (gap / size < CHANGE || Math.abs(now - at) < REST)) return; at = now; for (let k = 0; k < 12; k++) was[k] = next[k]; bake();
    },
    /** 圖形環境斷了：東西都沒了，下一次重烘 */
    lost() { off(); off = () => {}; try { baked?.dispose(); pm?.dispose(); } catch { /* 已經不在了 */ } baked = null; pm = null; at = -1e9; },
    close() { this.lost(); if (scene.environment) scene.environment = null; ball.geometry.dispose(); mat.dispose(); },
  };
}
