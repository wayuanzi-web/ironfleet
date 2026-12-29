// 整個畫面那一層：白光、玻璃起霧、鏡頭水膜。用到才畫。
import { Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { BLEND } from './shade/base.js';
/** @param {{ light: any, tNoise: any }} o */
export function makeGlass({ light, tNoise }) {
  // 全螢幕：x 白光、y 玻璃起霧、z 鏡頭水膜
  const see = { uAmt: { value: new Vector3() }, uWide: { value: 1 }, tNoise, uUp: light.uUp, uSunC: light.uSunC };
  const material = new ShaderMaterial({ ...BLEND, depthTest: false, uniforms: see, vertexShader: 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: /* glsl */`
uniform vec3 uAmt, uUp, uSunC; uniform float uWide; uniform sampler2D tNoise; varying vec2 v;
void main() {
  float r = length(v * vec2(uWide, 1.0)) / length(vec2(uWide, 1.0)), n = texture2D(tNoise, v * vec2(uWide, 1.0) * 0.4).r; vec3 c = uUp * 1.5 + uSunC * 0.35;
  float fog = smoothstep(0.0, 0.35, uAmt.y * 1.25 - (1.0 - r) * 0.9 - (1.0 - n) * 0.25) * 0.88, run = texture2D(tNoise, vec2(v.x * uWide * 0.7, v.y * 0.13 + uAmt.z * 0.5)).r, lens = smoothstep(1.0 - uAmt.z, 1.35 - uAmt.z, run + 0.25 * uAmt.z) * uAmt.z * 0.75, vCover = max(fog, lens), vAdd = 0.0;
  gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor = vec4(mix(gl_FragColor.rgb * vCover, vec3(1.0), uAmt.x), max(vCover, uAmt.x));
}` });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  return {
    mesh,
    /** @param {{ white: number, fog: number, lens: number, wide: number }} s */
    frame(s) { see.uAmt.value.set(s.white, s.fog, s.lens); see.uWide.value = s.wide; mesh.visible = s.white > 0.002 || s.fog > 0.002 || s.lens > 0.002; },
    dispose() { mesh.geometry.dispose(); material.dispose(); },
  };
}
